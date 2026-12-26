import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  getMidtransTransactionStatus,
  parseMidtransGrossAmount,
  parseMidtransTimestamp,
  requestMidtransRefund,
  type MidtransStatusResponse,
} from "@/lib/midtrans";
import { cancelKopsuOrder, syncKopsuOrderStatus } from "@/lib/kopsuDispatch";
import { transitionOrderStatus, type ActorTypeValue } from "@/lib/orderState";
import { enqueueOrderNotifications } from "@/lib/notifications/dispatcher";
import {
  evaluateRefundEligibility,
  generateRefundKey,
  isRefundKeyExpiredForRetry,
  PAID_KOPSU_STATUSES,
  resolveRefundChannel,
  type RefundEligibility,
} from "@/lib/refundPolicy";

export class RefundActionError extends Error {
  code: string;
  httpStatus: number;

  constructor(code: string, message: string, httpStatus = 409) {
    super(message);
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export async function getOrderRefundEligibility(orderId: bigint): Promise<RefundEligibility | null> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      status: true,
      payment: {
        select: {
          paymentType: true,
          acquirer: true,
          status: true,
          settlementTime: true,
          paidAt: true,
        },
      },
      refund: { select: { status: true } },
    },
  });
  if (!order) return null;

  return evaluateRefundEligibility({
    orderStatus: order.status,
    paymentType: order.payment?.paymentType,
    acquirer: order.payment?.acquirer,
    paymentStatus: order.payment?.status,
    settlementTime: order.payment?.settlementTime,
    paidAt: order.payment?.paidAt,
    refundStatus: order.refund?.status,
  });
}

function findMatchingRefundEntry(
  verifiedStatus: MidtransStatusResponse,
  refundKey?: string | null
) {
  const entries = Array.isArray(verifiedStatus.refunds) ? verifiedStatus.refunds : [];
  if (entries.length === 0) return null;
  if (refundKey) {
    const exact = entries.find((r) => r.refund_key === refundKey);
    if (exact) return exact;
  }
  return entries[entries.length - 1];
}

/**
 * Shared helper used by webhook, cron, and manual `refund_check` to sync DB state
 * from an authoritative Midtrans Get Status response.
 */
export async function syncRefundFromMidtransStatus(
  tx: Prisma.TransactionClient,
  params: {
    order: { id: bigint; status: string; totalSellIdr: bigint };
    payment: { id: bigint; amountIdr: bigint };
    verifiedStatus: MidtransStatusResponse;
    actorType: ActorTypeValue;
    actorId?: string | null;
  }
): Promise<{ status: string; bankConfirmedAt: string | null; orderStatus: string }> {
  const txStatus = params.verifiedStatus.transaction_status.toLowerCase();
  const isPartial = txStatus === "partial_refund";
  const isFullRefund = txStatus === "refund";

  const existingRefund = await tx.refund.findUnique({ where: { orderId: params.order.id } });
  const matched = findMatchingRefundEntry(params.verifiedStatus, existingRefund?.refundKey);
  const confirmedAt = parseMidtransTimestamp(matched?.bank_confirmed_at);
  const chargebackId =
    matched?.refund_chargeback_id != null
      ? String(matched.refund_chargeback_id).slice(0, 64)
      : existingRefund?.chargebackId ?? null;

  await tx.payment.update({
    where: { id: params.payment.id },
    data: { status: params.verifiedStatus.transaction_status.slice(0, 32) },
  });

  if (isPartial) {
    const refund = await tx.refund.upsert({
      where: { orderId: params.order.id },
      update: {
        status: "PARTIAL_REVIEW",
        needsReview: true,
        chargebackId,
        bankConfirmedAt: confirmedAt ?? existingRefund?.bankConfirmedAt ?? null,
        midtransStatusCode: params.verifiedStatus.status_code.slice(0, 16),
        midtransMessage: "Terdeteksi partial_refund dari Midtrans. Tinjau manual.".slice(0, 255),
      },
      create: {
        orderId: params.order.id,
        refundKey: matched?.refund_key?.slice(0, 64) ?? null,
        amountIdr: params.order.totalSellIdr,
        channel: resolveRefundChannel(
          params.verifiedStatus.payment_type,
          params.verifiedStatus.acquirer
        ),
        reason: matched?.reason?.slice(0, 255) || "Partial refund dari dashboard Midtrans.",
        status: "PARTIAL_REVIEW",
        needsReview: true,
        chargebackId,
        bankConfirmedAt: confirmedAt,
        midtransStatusCode: params.verifiedStatus.status_code.slice(0, 16),
        midtransMessage: "Terdeteksi partial_refund dari Midtrans. Tinjau manual.",
      },
    });
    return {
      status: refund.status,
      bankConfirmedAt: refund.bankConfirmedAt?.toISOString() ?? null,
      orderStatus: params.order.status,
    };
  }

  if (isFullRefund) {
    const nextRefundStatus = confirmedAt ? "TERKONFIRMASI" : "DITERIMA";
    const refund = await tx.refund.upsert({
      where: { orderId: params.order.id },
      update: {
        status: nextRefundStatus,
        chargebackId,
        bankConfirmedAt: confirmedAt ?? existingRefund?.bankConfirmedAt ?? null,
        processedAt: existingRefund?.processedAt ?? new Date(),
        midtransStatusCode: params.verifiedStatus.status_code.slice(0, 16),
        midtransMessage: confirmedAt
          ? "Refund terkonfirmasi bank."
          : "Refund diterima Midtrans, menunggu konfirmasi bank.",
      },
      create: {
        orderId: params.order.id,
        refundKey: matched?.refund_key?.slice(0, 64) ?? null,
        amountIdr: params.order.totalSellIdr,
        channel: resolveRefundChannel(
          params.verifiedStatus.payment_type,
          params.verifiedStatus.acquirer
        ),
        reason: matched?.reason?.slice(0, 255) || "Refund dari dashboard Midtrans.",
        status: nextRefundStatus,
        chargebackId,
        bankConfirmedAt: confirmedAt,
        processedAt: new Date(),
        midtransStatusCode: params.verifiedStatus.status_code.slice(0, 16),
        midtransMessage: confirmedAt
          ? "Refund terkonfirmasi bank."
          : "Refund diterima Midtrans, menunggu konfirmasi bank.",
      },
    });

    let nextOrderStatus = params.order.status;
    if (params.order.status !== "DIREFUND") {
      if (params.order.status !== "PERLU_REFUND") {
        await transitionOrderStatus(tx, {
          orderId: params.order.id,
          toStatus: "PERLU_REFUND",
          actorType: params.actorType,
          actorId: params.actorId ?? null,
          note: "Sinkron refund dari Midtrans.",
        });
      }
      const moved = await transitionOrderStatus(tx, {
        orderId: params.order.id,
        toStatus: "DIREFUND",
        actorType: params.actorType,
        actorId: params.actorId ?? null,
        note: confirmedAt
          ? "Refund penuh terkonfirmasi bank."
          : "Refund penuh diterima Midtrans.",
      });
      if (moved.transitioned) {
        await enqueueOrderNotifications(tx, { orderId: params.order.id, toStatus: "DIREFUND" });
      }
      nextOrderStatus = "DIREFUND";
    }

    return {
      status: refund.status,
      bankConfirmedAt: refund.bankConfirmedAt?.toISOString() ?? null,
      orderStatus: nextOrderStatus,
    };
  }

  return {
    status: existingRefund?.status ?? "DIMINTA",
    bankConfirmedAt: existingRefund?.bankConfirmedAt?.toISOString() ?? null,
    orderStatus: params.order.status,
  };
}

export async function checkMidtransRefundStatus(
  orderId: bigint,
  actorType: ActorTypeValue,
  actorId?: string | null
): Promise<{
  status: string;
  orderStatus: string;
  midtransStatus: string;
  bankConfirmedAt: string | null;
}> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { payment: true, refund: true },
  });
  if (!order || !order.payment) {
    throw new RefundActionError("payment_not_found", "Data pembayaran Midtrans tidak ditemukan.", 404);
  }

  const verifiedStatus = await getMidtransTransactionStatus(order.payment.midtransOrderId);
  const verifiedAmount = parseMidtransGrossAmount(verifiedStatus.gross_amount);
  if (verifiedAmount !== order.payment.amountIdr) {
    throw new RefundActionError("amount_mismatch", "Nominal status Midtrans tidak cocok.", 400);
  }

  const synced = await prisma.$transaction(async (tx) => {
    const lockedOrders = await tx.$queryRaw<
      Array<{ id: bigint; status: string; total_sell_idr: bigint }>
    >`SELECT id, status, total_sell_idr FROM orders WHERE id = ${orderId} FOR UPDATE`;
    const lockedOrder = lockedOrders[0];
    if (!lockedOrder) {
      throw new RefundActionError("not_found", "Order tidak ditemukan.", 404);
    }

    return syncRefundFromMidtransStatus(tx, {
      order: {
        id: lockedOrder.id,
        status: lockedOrder.status,
        totalSellIdr: BigInt(lockedOrder.total_sell_idr),
      },
      payment: { id: order.payment!.id, amountIdr: order.payment!.amountIdr },
      verifiedStatus,
      actorType,
      actorId,
    });
  });

  return {
    status: synced.status,
    orderStatus: synced.orderStatus,
    midtransStatus: verifiedStatus.transaction_status,
    bankConfirmedAt: synced.bankConfirmedAt,
  };
}

export async function executeMidtransRefund(params: {
  orderId: bigint;
  adminId: bigint;
  reason: string;
  confirmOrderCode: string;
  confirmPaidKopsu: boolean;
}) {
  const adminIdStr = String(params.adminId);
  const reason = params.reason.trim().slice(0, 255);
  if (!reason) {
    throw new RefundActionError("reason_required", "Alasan refund wajib diisi.", 400);
  }

  // Pre-check Kopsu cancellation outside DB transaction if order is awaiting Kopsu payment
  const preOrder = await prisma.order.findUnique({
    where: { id: params.orderId },
    include: { payment: true, refund: true },
  });
  if (!preOrder) {
    throw new RefundActionError("not_found", "Order tidak ditemukan.", 404);
  }
  if (params.confirmOrderCode.trim() !== preOrder.code) {
    throw new RefundActionError(
      "confirm_code_mismatch",
      `Konfirmasi kode order tidak cocok. Ketik "${preOrder.code}".`,
      400
    );
  }
  if (!preOrder.payment) {
    throw new RefundActionError("payment_not_found", "Pembayaran Midtrans tidak ditemukan.", 404);
  }

  if (preOrder.status === "MENUNGGU_BAYAR_KOPSU" && preOrder.kopsuOrderId) {
    const synced = await syncKopsuOrderStatus(
      preOrder.id,
      preOrder.kopsuOrderId,
      "admin",
      adminIdStr
    );
    if (synced.status === "DIPROSES" && !params.confirmPaidKopsu) {
      throw new RefundActionError(
        "kopsu_already_paid",
        "Order Kopsu ternyata sudah dibayar (DIPROSES). Centang konfirmasi kerugian modal untuk lanjut refund.",
        409
      );
    }
    if (synced.status === "MENUNGGU_BAYAR_KOPSU") {
      const cancelled = await cancelKopsuOrder(preOrder.kopsuOrderId);
      if (!cancelled.ok && cancelled.code === "cancel_failed") {
        throw new RefundActionError(
          "kopsu_cancel_failed",
          `Gagal membatalkan order Kopsu: ${cancelled.message} Cek status Kopsu lalu coba lagi.`,
          503
        );
      }
      // For `not_cancellable`, proceed only if user still wants to proceed after status check
    }
  }

  // Step 3: Lock order FOR UPDATE, re-validate eligibility, reserve refund_key, commit
  const reserved = await prisma.$transaction(async (tx) => {
    const lockedOrders = await tx.$queryRaw<
      Array<{ id: bigint; code: string; status: string; total_sell_idr: bigint }>
    >`SELECT id, code, status, total_sell_idr FROM orders WHERE id = ${params.orderId} FOR UPDATE`;
    const order = lockedOrders[0];
    if (!order) throw new RefundActionError("not_found", "Order tidak ditemukan.", 404);

    const payment = await tx.payment.findUnique({ where: { orderId: order.id } });
    if (!payment) {
      throw new RefundActionError("payment_not_found", "Pembayaran tidak ditemukan.", 404);
    }
    const existingRefund = await tx.refund.findUnique({ where: { orderId: order.id } });

    const eligibility = evaluateRefundEligibility({
      orderStatus: order.status,
      paymentType: payment.paymentType,
      acquirer: payment.acquirer,
      paymentStatus: payment.status,
      settlementTime: payment.settlementTime,
      paidAt: payment.paidAt,
      refundStatus: existingRefund?.status,
    });

    if (!eligibility.allowed) {
      throw new RefundActionError("refund_not_allowed", eligibility.blockedReason || "Order tidak dapat di-refund.", 409);
    }
    if (eligibility.channel === "MANUAL") {
      throw new RefundActionError(
        "manual_only",
        "Metode pembayaran ini tidak mendukung refund API Midtrans. Gunakan jalur refund manual.",
        409
      );
    }
    if (eligibility.isShopeePayMaintenance) {
      throw new RefundActionError(
        "shopeepay_maintenance",
        "ShopeePay menolak direct refund pukul 23.55–06.00 WIB. Coba lagi setelah 06.00 WIB.",
        409
      );
    }
    if (
      (PAID_KOPSU_STATUSES as readonly string[]).includes(order.status) &&
      !params.confirmPaidKopsu
    ) {
      throw new RefundActionError(
        "paid_kopsu_confirm_required",
        "Order sudah dibayar/diproses di Kopsu. Centang konfirmasi kerugian modal Kopsu.",
        400
      );
    }

    if (order.status !== "PERLU_REFUND") {
      const moved = await transitionOrderStatus(tx, {
        orderId: order.id,
        toStatus: "PERLU_REFUND",
        actorType: "admin",
        actorId: adminIdStr,
        note: `Refund diminta admin: ${reason}`.slice(0, 255),
      });
      if (moved.transitioned) {
        await enqueueOrderNotifications(tx, { orderId: order.id, toStatus: "PERLU_REFUND" });
      }
    }

    const nextAttemptSuffix = String((existingRefund?.attempts ?? 0) + 1);
    const shouldReuseKey =
      Boolean(existingRefund?.refundKey) &&
      !isRefundKeyExpiredForRetry(existingRefund?.firstAttemptAt);
    const refundKey = shouldReuseKey
      ? existingRefund!.refundKey!
      : generateRefundKey(order.code, nextAttemptSuffix);

    const prevHistory = Array.isArray(existingRefund?.keyHistoryJson)
      ? (existingRefund!.keyHistoryJson as string[])
      : [];
    const keyHistory =
      existingRefund?.refundKey && !shouldReuseKey
        ? [...prevHistory, existingRefund.refundKey]
        : prevHistory;

    const refund = await tx.refund.upsert({
      where: { orderId: order.id },
      update: {
        refundKey,
        channel: eligibility.channel,
        reason,
        keyHistoryJson: keyHistory as never,
      },
      create: {
        orderId: order.id,
        refundKey,
        amountIdr: BigInt(order.total_sell_idr),
        channel: eligibility.channel,
        reason,
        status: "DIMINTA",
        keyHistoryJson: keyHistory as never,
      },
    });

    return {
      orderId: order.id,
      refundId: refund.id,
      refundKey,
      amountIdr: refund.amountIdr,
      channel: eligibility.channel,
      midtransOrderId: payment.midtransOrderId,
      midtransTransactionId: payment.midtransTransactionId,
      paymentId: payment.id,
      wasKeyExpired: !shouldReuseKey && Boolean(existingRefund?.refundKey),
    };
  });

  // Step 4: Check Midtrans Get Status before calling refund
  const preStatus = await getMidtransTransactionStatus(reserved.midtransOrderId);
  if (preStatus.transaction_status.toLowerCase() === "refund") {
    const synced = await checkMidtransRefundStatus(reserved.orderId, "admin", adminIdStr);
    return { ok: true, alreadyRefunded: true, ...synced };
  }
  if (preStatus.transaction_status.toLowerCase() !== "settlement") {
    throw new RefundActionError(
      "not_settlement",
      `Transaksi Midtrans berstatus "${preStatus.transaction_status}", bukan settlement. Gunakan Cancel API atau cek status.`,
      409
    );
  }

  // Atomic claim: DIMINTA/GAGAL/TIDAK_PASTI -> MENGIRIM
  const claim = await prisma.refund.updateMany({
    where: {
      id: reserved.refundId,
      status: { in: ["DIMINTA", "GAGAL", "TIDAK_PASTI"] },
    },
    data: {
      status: "MENGIRIM",
      attempts: { increment: 1 },
      processedBy: params.adminId,
    },
  });
  if (claim.count !== 1) {
    throw new RefundActionError(
      "refund_in_progress",
      "Permintaan refund lain sedang diproses untuk order ini.",
      409
    );
  }

  await prisma.$executeRaw`UPDATE refunds SET first_attempt_at = COALESCE(first_attempt_at, NOW()) WHERE id = ${reserved.refundId}`;

  // Step 5: Call Midtrans Refund API OUTSIDE DB transaction
  // Prefer `transaction_id` (required for static QRIS GoPay refunds)
  const targetId = reserved.midtransTransactionId || reserved.midtransOrderId;
  const result = await requestMidtransRefund({
    transactionOrOrderId: targetId,
    channel: reserved.channel as "MIDTRANS_DIRECT" | "MIDTRANS_STANDARD",
    refundKey: reserved.refundKey,
    amountIdr: reserved.amountIdr,
    reason,
  });

  // Step 6: Persist result and transition order if accepted
  const saved = await prisma.$transaction(async (tx) => {
    const confirmedAt = parseMidtransTimestamp(result.bankConfirmedAt);
    if (result.ok) {
      const nextRefundStatus = confirmedAt ? "TERKONFIRMASI" : "DITERIMA";
      await tx.refund.update({
        where: { id: reserved.refundId },
        data: {
          status: nextRefundStatus,
          midtransStatusCode: result.statusCode.slice(0, 16),
          midtransMessage: result.statusMessage.slice(0, 255),
          chargebackId: result.refundChargebackId?.slice(0, 64) ?? null,
          bankConfirmedAt: confirmedAt,
          processedBy: params.adminId,
          processedAt: new Date(),
        },
      });
      await tx.payment.update({
        where: { id: reserved.paymentId },
        data: { status: "refund" },
      });
      const moved = await transitionOrderStatus(tx, {
        orderId: reserved.orderId,
        toStatus: "DIREFUND",
        actorType: "admin",
        actorId: adminIdStr,
        note: `Refund Midtrans diterima (${result.statusCode}, ${reserved.channel}).`,
      });
      if (moved.transitioned) {
        await enqueueOrderNotifications(tx, { orderId: reserved.orderId, toStatus: "DIREFUND" });
      }
      return { refundStatus: nextRefundStatus, orderStatus: "DIREFUND" };
    }

    const mappedStatus =
      result.outcome === "unknown" || result.outcome === "duplicate"
        ? "TIDAK_PASTI"
        : "GAGAL";
    await tx.refund.update({
      where: { id: reserved.refundId },
      data: {
        status: mappedStatus,
        midtransStatusCode: result.statusCode.slice(0, 16),
        midtransMessage: result.statusMessage.slice(0, 255),
        chargebackId: result.refundChargebackId?.slice(0, 64) ?? null,
      },
    });
    return { refundStatus: mappedStatus, orderStatus: "PERLU_REFUND" };
  });

  return {
    ok: result.ok,
    outcome: result.outcome,
    statusCode: result.statusCode,
    message: result.statusMessage,
    refundKey: reserved.refundKey,
    ...saved,
  };
}

export async function recordManualRefund(params: {
  orderId: bigint;
  adminId: bigint;
  reason: string;
  manualReference: string;
  confirmOrderCode?: string;
  confirmPaidKopsu?: boolean;
}) {
  const adminIdStr = String(params.adminId);
  const manualRef = params.manualReference.trim().slice(0, 128);
  const reason = params.reason.trim().slice(0, 255) || "Refund manual admin.";
  if (!manualRef) {
    throw new RefundActionError("proof_required", "Nomor bukti transfer refund manual wajib diisi.", 400);
  }

  return prisma.$transaction(async (tx) => {
    const lockedOrders = await tx.$queryRaw<
      Array<{ id: bigint; code: string; status: string; total_sell_idr: bigint }>
    >`SELECT id, code, status, total_sell_idr FROM orders WHERE id = ${params.orderId} FOR UPDATE`;
    const order = lockedOrders[0];
    if (!order) throw new RefundActionError("not_found", "Order tidak ditemukan.", 404);

    if (params.confirmOrderCode !== undefined && params.confirmOrderCode.trim() !== order.code) {
      throw new RefundActionError(
        "confirm_code_mismatch",
        `Konfirmasi kode order tidak cocok. Ketik "${order.code}".`,
        400
      );
    }

    const existingRefund = await tx.refund.findUnique({ where: { orderId: order.id } });
    if (existingRefund?.status === "TERKONFIRMASI") {
      throw new RefundActionError("refund_exists", "Refund sudah selesai sebelumnya.", 409);
    }
    if (order.status === "DIREFUND") {
      throw new RefundActionError("refund_exists", "Order sudah di-refund.", 409);
    }
    if (order.status === "MENGIRIM_KE_KOPSU") {
      throw new RefundActionError(
        "refund_not_allowed",
        "Hasil pengiriman ke Kopsu belum pasti. Sinkronkan Kopsu terlebih dahulu.",
        409
      );
    }
    if (
      (PAID_KOPSU_STATUSES as readonly string[]).includes(order.status) &&
      params.confirmPaidKopsu === false
    ) {
      throw new RefundActionError(
        "paid_kopsu_confirm_required",
        "Order sudah dibayar/diproses di Kopsu. Centang konfirmasi kerugian modal Kopsu.",
        400
      );
    }

    if (order.status !== "PERLU_REFUND") {
      await transitionOrderStatus(tx, {
        orderId: order.id,
        toStatus: "PERLU_REFUND",
        actorType: "admin",
        actorId: adminIdStr,
        note: `Refund manual: ${reason}`.slice(0, 255),
      });
    }

    const moved = await transitionOrderStatus(tx, {
      orderId: order.id,
      toStatus: "DIREFUND",
      actorType: "admin",
      actorId: adminIdStr,
      note: `Refund manual selesai (ref: ${manualRef}).`.slice(0, 255),
    });
    if (moved.transitioned) {
      await enqueueOrderNotifications(tx, { orderId: order.id, toStatus: "DIREFUND" });
    }

    await tx.refund.upsert({
      where: { orderId: order.id },
      update: {
        channel: "MANUAL",
        status: "TERKONFIRMASI",
        manualReference: manualRef,
        proofUrlOrNote: manualRef,
        processedBy: params.adminId,
        processedAt: new Date(),
        needsReview: false,
      },
      create: {
        orderId: order.id,
        amountIdr: BigInt(order.total_sell_idr),
        channel: "MANUAL",
        reason,
        status: "TERKONFIRMASI",
        manualReference: manualRef,
        proofUrlOrNote: manualRef,
        processedBy: params.adminId,
        processedAt: new Date(),
      },
    });

    return { ok: true, status: "DIREFUND", refundStatus: "TERKONFIRMASI" };
  });
}
