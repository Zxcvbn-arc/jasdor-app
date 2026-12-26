import { timingSafeEqualString } from "@/lib/adminCrypto";
import { prisma } from "@/lib/prisma";
import {
  getMidtransTransactionStatus,
  mapMidtransStatusToAction,
  parseMidtransGrossAmount,
} from "@/lib/midtrans";
import { calculateGatewayFeeEstimateBigInt } from "@/lib/pricing";
import { getFulfillmentSettings, getPricingSettings } from "@/lib/settingsServer";
import { transitionOrderStatus } from "@/lib/orderState";
import { dispatchOrderToKopsu, syncKopsuOrderStatus } from "@/lib/kopsuDispatch";
import {
  dispatchPendingNotifications,
  enqueueOrderNotifications,
} from "@/lib/notifications/dispatcher";
import { checkMidtransRefundStatus } from "@/lib/refund";

function isAuthorizedCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim() || "";
  if (!secret) return false;
  const auth = request.headers.get("authorization")?.trim() || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  return timingSafeEqualString(token, secret);
}

export async function POST(request: Request) {
  if (!isAuthorizedCron(request)) {
    return Response.json({ error: { code: "unauthorized" } }, { status: 401 });
  }

  const { qrisFeeBps } = await getPricingSettings();
  const report = {
    checkedPendingPayments: 0,
    markedPaid: 0,
    markedExpired: 0,
    dispatchedToKopsu: 0,
    syncedKopsu: 0,
    checkedRefunds: 0,
    confirmedRefunds: 0,
    errors: 0,
  };

  // 1. Reconcile MENUNGGU_PEMBAYARAN orders against Midtrans Get Status API
  const pendingOrders = await prisma.order.findMany({
    where: { status: "MENUNGGU_PEMBAYARAN" },
    include: { payment: true },
    orderBy: { createdAt: "asc" },
    take: 25,
  });

  for (const order of pendingOrders) {
    if (!order.payment) continue;
    report.checkedPendingPayments += 1;
    try {
      const mt = await getMidtransTransactionStatus(order.payment.midtransOrderId);
      const amount = parseMidtransGrossAmount(mt.gross_amount);
      if (amount !== order.payment.amountIdr) continue;
      const action = mapMidtransStatusToAction(mt.transaction_status, mt.fraud_status);

      if (action === "paid") {
        const feeEstimate = calculateGatewayFeeEstimateBigInt(amount, qrisFeeBps);
        await prisma.$transaction(async (tx) => {
          await tx.payment.update({
            where: { id: order.payment!.id },
            data: {
              status: mt.transaction_status.slice(0, 32),
              midtransTransactionId: mt.transaction_id?.slice(0, 64) ?? null,
              paymentType: mt.payment_type?.slice(0, 64) ?? null,
              gatewayFeeIdr: feeEstimate,
              gatewayFeeIsEstimate: true,
              paidAt: new Date(),
            },
          });
          const moved = await transitionOrderStatus(tx, {
            orderId: order.id,
            toStatus: "DIBAYAR",
            actorType: "cron",
            note: `Rekonsiliasi Midtrans: ${mt.transaction_status}`,
          });
          if (moved.transitioned) {
            await enqueueOrderNotifications(tx, { orderId: order.id, toStatus: "DIBAYAR" });
          }
        });
        report.markedPaid += 1;
      } else if (action === "expired" || order.expiresAt <= new Date()) {
        await prisma.$transaction(async (tx) => {
          await tx.payment.update({
            where: { id: order.payment!.id },
            data: { status: action === "expired" ? mt.transaction_status.slice(0, 32) : "expire" },
          });
          const moved = await transitionOrderStatus(tx, {
            orderId: order.id,
            toStatus: "KEDALUWARSA",
            actorType: "cron",
            note: action === "expired" ? `Midtrans: ${mt.transaction_status}` : "Melewati batas waktu bayar.",
          });
          if (moved.transitioned) {
            await enqueueOrderNotifications(tx, { orderId: order.id, toStatus: "KEDALUWARSA" });
          }
        });
        report.markedExpired += 1;
      }
    } catch {
      report.errors += 1;
    }
  }

  // 2. Dispatch any DIBAYAR order that hasn't been claimed yet (only when auto-dispatch is enabled)
  const { autoDispatchToKopsu } = await getFulfillmentSettings();
  if (autoDispatchToKopsu) {
    const paidOrders = await prisma.order.findMany({
      where: { status: "DIBAYAR" },
      select: { id: true },
      orderBy: { createdAt: "asc" },
      take: 20,
    });

    for (const order of paidOrders) {
      try {
        const res = await dispatchOrderToKopsu(order.id, "cron");
        if (res.claimed) report.dispatchedToKopsu += 1;
      } catch {
        report.errors += 1;
      }
    }
  }

  // 3. Poll active Kopsu orders
  const activeKopsuOrders = await prisma.order.findMany({
    where: {
      status: { in: ["MENGIRIM_KE_KOPSU", "MENUNGGU_BAYAR_KOPSU", "DIPROSES"] },
      kopsuOrderId: { not: null },
    },
    select: { id: true, kopsuOrderId: true },
    orderBy: { updatedAt: "asc" },
    take: 25,
  });

  for (const order of activeKopsuOrders) {
    if (!order.kopsuOrderId) continue;
    try {
      await syncKopsuOrderStatus(order.id, order.kopsuOrderId, "cron");
      report.syncedKopsu += 1;
    } catch {
      report.errors += 1;
    }
  }

  // 4. Reconcile in-flight/unconfirmed Midtrans refunds (READ-ONLY: never initiates new refunds)
  const pendingRefunds = await prisma.refund.findMany({
    where: {
      status: { in: ["MENGIRIM", "TIDAK_PASTI", "DITERIMA"] },
    },
    select: { orderId: true },
    orderBy: { updatedAt: "asc" },
    take: 25,
  });

  for (const r of pendingRefunds) {
    report.checkedRefunds += 1;
    try {
      const res = await checkMidtransRefundStatus(r.orderId, "cron");
      if (res.status === "TERKONFIRMASI") report.confirmedRefunds += 1;
    } catch {
      report.errors += 1;
    }
  }

  // 4. Retry pending/failed outbox notifications
  const notifications = await dispatchPendingNotifications({ limit: 30 });

  return Response.json({ ok: true, report: { ...report, notifications } });
}
