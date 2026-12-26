import { prisma } from "@/lib/prisma";
import {
  computeMidtransEventHash,
  getMidtransConfig,
  getMidtransTransactionStatus,
  mapMidtransStatusToAction,
  parseMidtransGrossAmount,
  parseMidtransTimestamp,
  verifyMidtransSignature,
} from "@/lib/midtrans";
import { calculateGatewayFeeEstimateBigInt } from "@/lib/pricing";
import { getFulfillmentSettings, getPricingSettings } from "@/lib/settingsServer";
import { transitionOrderStatus } from "@/lib/orderState";
import { dispatchOrderToKopsu } from "@/lib/kopsuDispatch";
import { syncRefundFromMidtransStatus } from "@/lib/refund";
import {
  dispatchPendingNotifications,
  enqueueOrderNotifications,
} from "@/lib/notifications/dispatcher";

export async function POST(request: Request) {
  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  let signatureSecretKey: string;
  try {
    signatureSecretKey = getMidtransConfig().signatureSecretKey;
  } catch {
    return Response.json({ error: "midtrans_not_configured" }, { status: 503 });
  }

  // 1. Verify webhook signature using Signature Secret Key (timing-safe)
  if (!verifyMidtransSignature(payload, signatureSecretKey)) {
    return Response.json({ error: "invalid_signature" }, { status: 403 });
  }

  const midtransOrderId = typeof payload.order_id === "string" ? payload.order_id.trim() : "";
  if (!midtransOrderId) {
    return Response.json({ error: "missing_order_id" }, { status: 400 });
  }

  // 2. Confirm authoritative status directly via Midtrans Get Status API
  let verifiedStatus;
  try {
    verifiedStatus = await getMidtransTransactionStatus(midtransOrderId);
  } catch {
    // Ask Midtrans to retry later if status API is temporarily unreachable
    return Response.json({ error: "status_check_failed" }, { status: 503 });
  }

  if (verifiedStatus.order_id !== midtransOrderId) {
    return Response.json({ error: "order_id_mismatch" }, { status: 400 });
  }

  let verifiedAmount: bigint;
  try {
    verifiedAmount = parseMidtransGrossAmount(verifiedStatus.gross_amount);
  } catch {
    return Response.json({ error: "invalid_gross_amount" }, { status: 400 });
  }

  const eventHash = computeMidtransEventHash(verifiedStatus);

  const { qrisFeeBps } = await getPricingSettings();
  const action = mapMidtransStatusToAction(
    verifiedStatus.transaction_status,
    verifiedStatus.fraud_status
  );

  let orderIdToDispatch: bigint | null = null;
  let orderIdToNotify: bigint | null = null;

  try {
    // 3. Atomic DB transaction with row lock (SELECT ... FOR UPDATE)
    await prisma.$transaction(async (tx) => {
      const existingEvent = await tx.paymentEvent.findUnique({
        where: { eventHash },
        select: { id: true },
      });

      const lockedPayments = await tx.$queryRaw<
        Array<{ id: bigint; order_id: bigint; amount_idr: bigint; status: string }>
      >`SELECT id, order_id, amount_idr, status FROM payments WHERE midtrans_order_id = ${midtransOrderId} FOR UPDATE`;

      const payment = lockedPayments[0];
      if (!payment) {
        if (!existingEvent) {
          await tx.paymentEvent.create({
            data: {
              paymentId: null,
              midtransOrderId,
              eventHash,
              transactionStatus: verifiedStatus.transaction_status.slice(0, 32),
              fraudStatus: verifiedStatus.fraud_status?.slice(0, 32) ?? null,
              payloadJson: verifiedStatus as never,
              processed: false,
            },
          });
        }
        return;
      }

      if (BigInt(payment.amount_idr) !== verifiedAmount) {
        throw new Error("AMOUNT_MISMATCH");
      }

      if (existingEvent) {
        return;
      }

      const lockedOrders = await tx.$queryRaw<
        Array<{ id: bigint; status: string; total_sell_idr: bigint }>
      >`SELECT id, status, total_sell_idr FROM orders WHERE id = ${payment.order_id} FOR UPDATE`;
      const order = lockedOrders[0];
      if (!order) return;

      await tx.paymentEvent.create({
        data: {
          paymentId: payment.id,
          midtransOrderId,
          eventHash,
          transactionStatus: verifiedStatus.transaction_status.slice(0, 32),
          fraudStatus: verifiedStatus.fraud_status?.slice(0, 32) ?? null,
          payloadJson: verifiedStatus as never,
          processed: true,
        },
      });

      const feeEstimate = calculateGatewayFeeEstimateBigInt(verifiedAmount, qrisFeeBps);

      if (action === "paid") {
        // Never regress an already-refunded order on a late settlement webhook
        if (order.status === "DIREFUND") {
          return;
        }
        const settlementTime = parseMidtransTimestamp(verifiedStatus.settlement_time);
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: verifiedStatus.transaction_status.slice(0, 32),
            midtransTransactionId: verifiedStatus.transaction_id?.slice(0, 64) ?? null,
            paymentType: verifiedStatus.payment_type?.slice(0, 64) ?? null,
            acquirer: verifiedStatus.acquirer?.slice(0, 32) ?? null,
            settlementTime,
            gatewayFeeIdr: feeEstimate,
            gatewayFeeIsEstimate: true,
            paidAt: settlementTime ?? new Date(),
          },
        });

        if (order.status === "MENUNGGU_PEMBAYARAN") {
          const moved = await transitionOrderStatus(tx, {
            orderId: order.id,
            toStatus: "DIBAYAR",
            actorType: "webhook",
            actorId: verifiedStatus.transaction_id ?? null,
            note: `Pembayaran Midtrans terkonfirmasi (${verifiedStatus.transaction_status}).`,
          });
          if (moved.transitioned) {
            await enqueueOrderNotifications(tx, { orderId: order.id, toStatus: "DIBAYAR" });
            orderIdToDispatch = order.id;
            orderIdToNotify = order.id;
          }
        } else if (order.status === "KEDALUWARSA" || order.status === "DIBATALKAN") {
          // Late payment after expiry/cancel -> refund queue, NEVER dispatch to Kopsu!
          const moved = await transitionOrderStatus(tx, {
            orderId: order.id,
            toStatus: "PERLU_REFUND",
            actorType: "webhook",
            actorId: verifiedStatus.transaction_id ?? null,
            note: "Pembayaran masuk setelah order kedaluwarsa/dibatalkan.",
          });
          await tx.refund.upsert({
            where: { orderId: order.id },
            update: {},
            create: {
              orderId: order.id,
              amountIdr: BigInt(order.total_sell_idr),
              reason: "Pembayaran diterima setelah batas waktu/batal.",
              status: "DIMINTA",
            },
          });
          if (moved.transitioned) {
            await enqueueOrderNotifications(tx, { orderId: order.id, toStatus: "PERLU_REFUND" });
            orderIdToNotify = order.id;
          }
        }
      } else if (action === "expired") {
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: verifiedStatus.transaction_status.slice(0, 32) },
        });
        if (order.status === "MENUNGGU_PEMBAYARAN") {
          const moved = await transitionOrderStatus(tx, {
            orderId: order.id,
            toStatus: "KEDALUWARSA",
            actorType: "webhook",
            actorId: verifiedStatus.transaction_id ?? null,
            note: `Pembayaran gagal/kedaluwarsa (${verifiedStatus.transaction_status}).`,
          });
          if (moved.transitioned) {
            await enqueueOrderNotifications(tx, { orderId: order.id, toStatus: "KEDALUWARSA" });
            orderIdToNotify = order.id;
          }
        }
      } else if (action === "refunded") {
        await syncRefundFromMidtransStatus(tx, {
          order: {
            id: order.id,
            status: order.status,
            totalSellIdr: BigInt(order.total_sell_idr),
          },
          payment: { id: payment.id, amountIdr: BigInt(payment.amount_idr) },
          verifiedStatus,
          actorType: "webhook",
          actorId: verifiedStatus.transaction_id ?? null,
        });
        orderIdToNotify = order.id;
      }
      // action === "pending": intentionally NEVER regress status of an already paid/later order.
    });
  } catch (err) {
    if (err instanceof Error && err.message === "AMOUNT_MISMATCH") {
      return Response.json({ error: "amount_mismatch" }, { status: 400 });
    }
    // Return 500 so Midtrans retries the webhook when DB fails
    return Response.json({ error: "db_error" }, { status: 500 });
  }

  // 4. Dispatch to Kopsu OUTSIDE DB transaction (only after commit, if auto-dispatch is enabled!)
  if (orderIdToDispatch !== null) {
    try {
      const { autoDispatchToKopsu } = await getFulfillmentSettings();
      if (autoDispatchToKopsu) {
        await dispatchOrderToKopsu(orderIdToDispatch, "system");
      }
    } catch {
      // Cron reconciler will pick up any order remaining in DIBAYAR when auto-dispatch is enabled
    }
  }

  if (orderIdToNotify !== null) {
    await dispatchPendingNotifications({ orderId: orderIdToNotify });
  }

  return Response.json({ ok: true });
}
