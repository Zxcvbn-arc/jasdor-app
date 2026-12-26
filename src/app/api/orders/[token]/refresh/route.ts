import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  getMidtransTransactionStatus,
  mapMidtransStatusToAction,
  parseMidtransGrossAmount,
} from "@/lib/midtrans";
import { calculateGatewayFeeEstimateBigInt } from "@/lib/pricing";
import { getFulfillmentSettings, getPricingSettings } from "@/lib/settingsServer";
import { transitionOrderStatus } from "@/lib/orderState";
import { dispatchOrderToKopsu } from "@/lib/kopsuDispatch";
import {
  dispatchPendingNotifications,
  enqueueOrderNotifications,
} from "@/lib/notifications/dispatcher";

const TOKEN_PATTERN = /^[a-f0-9]{48}$/;
const REFRESH_COOLDOWN_MS = 5000;
const lastRefreshByToken = new Map<string, number>();

export async function POST(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!TOKEN_PATTERN.test(token)) {
    return Response.json(
      { error: { code: "not_found", message: "Pesanan tidak ditemukan." } },
      { status: 404 }
    );
  }

  const order = await prisma.order.findUnique({
    where: { accessToken: token },
    select: {
      id: true,
      status: true,
      totalSellIdr: true,
      expiresAt: true,
      payment: {
        select: {
          id: true,
          midtransOrderId: true,
          amountIdr: true,
        },
      },
    },
  });

  if (!order) {
    return Response.json(
      { error: { code: "not_found", message: "Pesanan tidak ditemukan." } },
      { status: 404 }
    );
  }

  // Only poll Midtrans for orders still awaiting payment.
  if (order.status !== "MENUNGGU_PEMBAYARAN" || !order.payment) {
    return Response.json({
      ok: true,
      checked: false,
      updated: false,
      status: order.status,
    });
  }

  const now = Date.now();
  const lastCheck = lastRefreshByToken.get(token) ?? 0;
  if (now - lastCheck < REFRESH_COOLDOWN_MS) {
    return Response.json({
      ok: true,
      checked: false,
      updated: false,
      status: order.status,
      message: "Tunggu sebentar sebelum memeriksa ulang ke Midtrans.",
    });
  }
  lastRefreshByToken.set(token, now);

  let verifiedStatus;
  try {
    verifiedStatus = await getMidtransTransactionStatus(order.payment.midtransOrderId);
  } catch {
    return Response.json(
      {
        error: {
          code: "midtrans_check_failed",
          message: "Belum dapat memeriksa status pembayaran ke Midtrans. Coba lagi sebentar lagi.",
        },
      },
      { status: 502 }
    );
  }

  if (verifiedStatus.order_id !== order.payment.midtransOrderId) {
    return Response.json(
      { error: { code: "order_id_mismatch", message: "Respons Midtrans tidak cocok dengan pesanan." } },
      { status: 502 }
    );
  }

  let verifiedAmount: bigint;
  try {
    verifiedAmount = parseMidtransGrossAmount(verifiedStatus.gross_amount);
  } catch {
    return Response.json(
      { error: { code: "invalid_gross_amount", message: "Nominal dari Midtrans tidak valid." } },
      { status: 502 }
    );
  }

  if (verifiedAmount !== order.payment.amountIdr) {
    return Response.json(
      { error: { code: "amount_mismatch", message: "Nominal pembayaran tidak cocok dengan pesanan." } },
      { status: 409 }
    );
  }

  const eventHash = createHash("sha256")
    .update(
      JSON.stringify({
        order_id: verifiedStatus.order_id,
        transaction_id: verifiedStatus.transaction_id ?? "",
        transaction_status: verifiedStatus.transaction_status,
        fraud_status: verifiedStatus.fraud_status ?? "",
        gross_amount: verifiedStatus.gross_amount,
        status_code: verifiedStatus.status_code,
      })
    )
    .digest("hex");

  const { qrisFeeBps } = await getPricingSettings();
  const action = mapMidtransStatusToAction(
    verifiedStatus.transaction_status,
    verifiedStatus.fraud_status
  );

  let orderIdToDispatch: bigint | null = null;
  let orderIdToNotify: bigint | null = null;
  let updated = false;
  let latestStatus: string = order.status;

  try {
    await prisma.$transaction(async (tx) => {
      const lockedPayments = await tx.$queryRaw<
        Array<{ id: bigint; order_id: bigint; amount_idr: bigint }>
      >`SELECT id, order_id, amount_idr FROM payments WHERE id = ${order.payment!.id} FOR UPDATE`;
      const payment = lockedPayments[0];
      if (!payment || BigInt(payment.amount_idr) !== verifiedAmount) {
        return;
      }

      const lockedOrders = await tx.$queryRaw<
        Array<{ id: bigint; status: string; total_sell_idr: bigint }>
      >`SELECT id, status, total_sell_idr FROM orders WHERE id = ${payment.order_id} FOR UPDATE`;
      const lockedOrder = lockedOrders[0];
      if (!lockedOrder) return;
      latestStatus = lockedOrder.status;

      const existingEvent = await tx.paymentEvent.findUnique({
        where: { eventHash },
        select: { id: true },
      });
      if (!existingEvent) {
        await tx.paymentEvent.create({
          data: {
            paymentId: payment.id,
            midtransOrderId: verifiedStatus.order_id,
            eventHash,
            transactionStatus: verifiedStatus.transaction_status.slice(0, 32),
            fraudStatus: verifiedStatus.fraud_status?.slice(0, 32) ?? null,
            payloadJson: verifiedStatus as never,
            processed: true,
          },
        });
      }

      const feeEstimate = calculateGatewayFeeEstimateBigInt(verifiedAmount, qrisFeeBps);

      if (action === "paid") {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: verifiedStatus.transaction_status.slice(0, 32),
            midtransTransactionId: verifiedStatus.transaction_id?.slice(0, 64) ?? null,
            paymentType: verifiedStatus.payment_type?.slice(0, 64) ?? null,
            gatewayFeeIdr: feeEstimate,
            gatewayFeeIsEstimate: true,
            paidAt: new Date(),
          },
        });

        if (lockedOrder.status === "MENUNGGU_PEMBAYARAN") {
          const moved = await transitionOrderStatus(tx, {
            orderId: lockedOrder.id,
            toStatus: "DIBAYAR",
            actorType: "customer",
            note: `Pembayaran Midtrans terkonfirmasi saat cek manual (${verifiedStatus.transaction_status}).`,
          });
          if (moved.transitioned) {
            await enqueueOrderNotifications(tx, { orderId: lockedOrder.id, toStatus: "DIBAYAR" });
            updated = true;
            latestStatus = "DIBAYAR";
            orderIdToDispatch = lockedOrder.id;
            orderIdToNotify = lockedOrder.id;
          }
        } else if (lockedOrder.status === "KEDALUWARSA" || lockedOrder.status === "DIBATALKAN") {
          const moved = await transitionOrderStatus(tx, {
            orderId: lockedOrder.id,
            toStatus: "PERLU_REFUND",
            actorType: "customer",
            note: "Pembayaran masuk setelah order kedaluwarsa/dibatalkan (cek manual).",
          });
          await tx.refund.upsert({
            where: { orderId: lockedOrder.id },
            update: {},
            create: {
              orderId: lockedOrder.id,
              amountIdr: BigInt(lockedOrder.total_sell_idr),
              reason: "Pembayaran diterima setelah batas waktu/batal.",
              status: "DIMINTA",
            },
          });
          if (moved.transitioned) {
            await enqueueOrderNotifications(tx, { orderId: lockedOrder.id, toStatus: "PERLU_REFUND" });
            updated = true;
            latestStatus = "PERLU_REFUND";
            orderIdToNotify = lockedOrder.id;
          }
        }
      } else if (
        action === "expired" ||
        (action === "pending" && order.expiresAt <= new Date())
      ) {
        const paymentStatus =
          action === "expired" ? verifiedStatus.transaction_status.slice(0, 32) : "expire";
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: paymentStatus },
        });
        if (lockedOrder.status === "MENUNGGU_PEMBAYARAN") {
          const moved = await transitionOrderStatus(tx, {
            orderId: lockedOrder.id,
            toStatus: "KEDALUWARSA",
            actorType: "customer",
            note:
              action === "expired"
                ? `Pembayaran gagal/kedaluwarsa (${verifiedStatus.transaction_status}).`
                : "Melewati batas waktu bayar.",
          });
          if (moved.transitioned) {
            await enqueueOrderNotifications(tx, { orderId: lockedOrder.id, toStatus: "KEDALUWARSA" });
            updated = true;
            latestStatus = "KEDALUWARSA";
            orderIdToNotify = lockedOrder.id;
          }
        }
      }
    });
  } catch {
    return Response.json(
      { error: { code: "db_error", message: "Gagal memperbarui status pesanan." } },
      { status: 500 }
    );
  }

  // Dispatch to Kopsu OUTSIDE DB transaction (only after commit, if auto-dispatch is enabled!)
  if (orderIdToDispatch !== null) {
    try {
      const { autoDispatchToKopsu } = await getFulfillmentSettings();
      if (autoDispatchToKopsu) {
        const dispatched = await dispatchOrderToKopsu(orderIdToDispatch, "system");
        if (dispatched.status) {
          latestStatus = dispatched.status;
        }
      }
    } catch {
      // Cron reconciler will pick up any order remaining in DIBAYAR when auto-dispatch is enabled
    }
  }

  if (orderIdToNotify !== null) {
    await dispatchPendingNotifications({ orderId: orderIdToNotify });
  }

  return Response.json({
    ok: true,
    checked: true,
    updated,
    status: latestStatus,
    midtransStatus: verifiedStatus.transaction_status,
  });
}
