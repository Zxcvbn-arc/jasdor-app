import { prisma } from "@/lib/prisma";
import { fetchKopsuShop } from "@/lib/kopsuServer";
import { transitionOrderStatus } from "@/lib/orderState";
import {
  dispatchPendingNotifications,
  enqueueOrderNotifications,
} from "@/lib/notifications/dispatcher";
import type { KopsuOrderResponse } from "@/types/store";

const TERMINAL_KOPSU_ERRORS = new Set([
  "no_voucher",
  "voucher_rejected",
  "sold_out",
  "item_unavailable",
  "store_closed",
  "schedule_rejected",
  "payment_unavailable",
  "packaging_unavailable",
  "points_insufficient",
  "account_busy",
  "account_banned",
  "order_failed",
  "outlet_warning",
  "invalid_items",
  "invalid_option",
  "option_unavailable",
]);

/**
 * Atomically claims a DIBAYAR order (`WHERE id=? AND status='DIBAYAR'`), persists
 * idempotency_key + payload before calling Kopsu, and NEVER holds a DB transaction open
 * during the external HTTP call.
 */
export async function dispatchOrderToKopsu(
  orderId: bigint,
  actorType: "system" | "cron" | "admin" = "system",
  actorId?: string | null
): Promise<{ claimed: boolean; status?: string; kopsuOrderId?: string | null; note?: string }> {
  // 1. Atomic claim outside long transaction (single conditional UPDATE)
  const claimed = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        code: true,
        status: true,
        idempotencyKey: true,
        kopsuPayloadJson: true,
        kopsuOrderId: true,
      },
    });
    if (!order || (order.status !== "DIBAYAR" && order.status !== "GAGAL_KOPSU")) {
      return null;
    }
    if (order.status === "GAGAL_KOPSU" && actorType !== "admin") {
      return null;
    }

    // Reuse existing idempotency_key on retry so Kopsu never creates duplicates
    const idempotencyKey = (order.idempotencyKey || `order-${order.code}`).slice(0, 64);

    const moved = await transitionOrderStatus(tx, {
      orderId: order.id,
      toStatus: "MENGIRIM_KE_KOPSU",
      actorType,
      actorId,
      note: "Klaim atomik sebelum mengirim ke Kopsu",
      extraData: { idempotencyKey },
    });
    if (!moved.transitioned) return null;

    return {
      id: order.id,
      idempotencyKey,
      payload: order.kopsuPayloadJson as Record<string, unknown> | null,
      kopsuOrderId: order.kopsuOrderId,
    };
  });

  if (!claimed) {
    return { claimed: false, note: "Order sudah diklaim atau bukan status DIBAYAR." };
  }

  // If we already have a kopsuOrderId from a previous attempt, sync status instead of POSTing again.
  if (claimed.kopsuOrderId) {
    const synced = await syncKopsuOrderStatus(claimed.id, claimed.kopsuOrderId, actorType, actorId);
    return { claimed: true, kopsuOrderId: claimed.kopsuOrderId, status: synced.status };
  }

  if (!claimed.payload) {
    await prisma.$transaction(async (tx) => {
      const moved = await transitionOrderStatus(tx, {
        orderId: claimed.id,
        toStatus: "PERLU_REFUND",
        actorType: "system",
        note: "Payload Kopsu kosong, tidak dapat mengirim order.",
        extraData: { kopsuErrorCode: "missing_payload" },
      });
      await tx.refund.upsert({
        where: { orderId: claimed.id },
        update: {},
        create: {
          orderId: claimed.id,
          amountIdr: (
            await tx.order.findUniqueOrThrow({
              where: { id: claimed.id },
              select: { totalSellIdr: true },
            })
          ).totalSellIdr,
          reason: "Payload order Kopsu tidak tersedia.",
          status: "DIMINTA",
        },
      });
      if (moved.transitioned) {
        await enqueueOrderNotifications(tx, { orderId: claimed.id, toStatus: "PERLU_REFUND" });
      }
    });
    await dispatchPendingNotifications({ orderId: claimed.id });
    return { claimed: true, status: "PERLU_REFUND" };
  }

  // 2. Call Kopsu OUTSIDE any DB transaction
  const res = await fetchKopsuShop("POST", "/shop/orders", {
    body: claimed.payload,
    idempotencyKey: claimed.idempotencyKey,
    timeoutMs: 60000,
  });

  // Network timeout / 5xx / restarting means UNKNOWN outcome — DO NOT retry blindly or refund!
  if (res.status >= 500 || res.status === 0) {
    await prisma.order.update({
      where: { id: claimed.id },
      data: {
        kopsuErrorCode: "in_doubt",
        kopsuErrorMessage: "Hasil pengiriman ke Kopsu belum diketahui (timeout/5xx). Cek rekonsiliasi.",
      },
    });
    return { claimed: true, status: "MENGIRIM_KE_KOPSU", note: "in_doubt" };
  }

  const data = res.data as Partial<KopsuOrderResponse> & {
    error?: { code?: string; message?: string };
  };

  if (res.status < 200 || res.status >= 300 || !data?.id) {
    const errCode = data?.error?.code || "order_failed";
    const errMsg = data?.error?.message || "Gagal membuat order di Kopsu.";

    if (errCode === "in_doubt") {
      await prisma.order.update({
        where: { id: claimed.id },
        data: { kopsuErrorCode: errCode, kopsuErrorMessage: errMsg.slice(0, 255) },
      });
      return { claimed: true, status: "MENGIRIM_KE_KOPSU", note: "in_doubt" };
    }

    if (TERMINAL_KOPSU_ERRORS.has(errCode) || res.status >= 400) {
      await prisma.$transaction(async (tx) => {
        const moved = await transitionOrderStatus(tx, {
          orderId: claimed.id,
          toStatus: "GAGAL_KOPSU",
          actorType: "system",
          note: `${errCode}: ${errMsg}`.slice(0, 255),
          extraData: {
            kopsuErrorCode: errCode.slice(0, 64),
            kopsuErrorMessage: errMsg.slice(0, 255),
          },
        });
        if (moved.transitioned) {
          await enqueueOrderNotifications(tx, { orderId: claimed.id, toStatus: "GAGAL_KOPSU" });
        }
      });
      await dispatchPendingNotifications({ orderId: claimed.id });
      return { claimed: true, status: "GAGAL_KOPSU", note: errCode };
    }
    return { claimed: true, status: "MENGIRIM_KE_KOPSU", note: errCode };
  }

  // Persist kopsu_order_id immediately before applying status mapping
  await prisma.order.update({
    where: { id: claimed.id },
    data: {
      kopsuOrderId: data.id,
      kopsuPaymentJson: (data.payment ?? undefined) as never,
      kopsuQueueNumber: data.queue_number ?? null,
    },
  });

  const synced = await applyKopsuOrderSnapshot(claimed.id, data as KopsuOrderResponse, actorType, actorId);
  return { claimed: true, kopsuOrderId: data.id, status: synced };
}

export async function cancelKopsuOrder(
  kopsuOrderId: string
): Promise<{ ok: boolean; code: string; message: string }> {
  const res = await fetchKopsuShop(
    "POST",
    `/shop/orders/${encodeURIComponent(kopsuOrderId)}/cancel`,
    { timeoutMs: 15000 }
  );
  if (res.status >= 200 && res.status < 300) {
    return { ok: true, code: "cancelled", message: "Order Kopsu dibatalkan." };
  }
  const data = res.data as { error?: { code?: string; message?: string } } | null;
  return {
    ok: false,
    code: data?.error?.code || (res.status === 0 || res.status >= 500 ? "cancel_failed" : "not_cancellable"),
    message: data?.error?.message || `Gagal membatalkan order Kopsu (HTTP ${res.status}).`,
  };
}

export async function syncKopsuOrderStatus(
  orderId: bigint,
  kopsuOrderId: string,
  actorType: "system" | "cron" | "admin" = "cron",
  actorId?: string | null
): Promise<{ status: string }> {
  const res = await fetchKopsuShop("GET", `/shop/orders/${encodeURIComponent(kopsuOrderId)}`, {
    timeoutMs: 15000,
  });
  if (res.status < 200 || res.status >= 300) {
    return { status: "unchanged" };
  }
  const data = res.data as KopsuOrderResponse;
  const status = await applyKopsuOrderSnapshot(orderId, data, actorType, actorId);
  return { status };
}

async function applyKopsuOrderSnapshot(
  orderId: bigint,
  data: KopsuOrderResponse,
  actorType: "system" | "cron" | "admin",
  actorId?: string | null
): Promise<string> {
  const extraData: Record<string, unknown> = {
    kopsuOrderId: data.id,
    ...(data.payment ? { kopsuPaymentJson: data.payment as never } : {}),
    ...(data.queue_number ? { kopsuQueueNumber: String(data.queue_number).slice(0, 64) } : {}),
    ...(data.receipt ? { kopsuReceiptJson: data.receipt as never } : {}),
    ...(data.error?.code ? { kopsuErrorCode: String(data.error.code).slice(0, 64) } : {}),
    ...(data.error?.message ? { kopsuErrorMessage: String(data.error.message).slice(0, 255) } : {}),
  };

  // Record awaiting_payment bill expiry fallback (+15 min for owner visibility)
  if (data.status === "awaiting_payment") {
    extraData.kopsuBillExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  }

  const nextStatus = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: { id: true, status: true },
    });
    if (!order) return "missing";

    if (data.status === "processing") {
      await tx.order.update({ where: { id: orderId }, data: extraData });
      return order.status;
    }

    let target: "MENUNGGU_BAYAR_KOPSU" | "DIPROSES" | "SELESAI" | "GAGAL_KOPSU" | null = null;
    if (data.status === "awaiting_payment" && order.status === "MENGIRIM_KE_KOPSU") {
      target = "MENUNGGU_BAYAR_KOPSU";
    } else if (
      data.status === "paid" &&
      (order.status === "MENGIRIM_KE_KOPSU" || order.status === "MENUNGGU_BAYAR_KOPSU")
    ) {
      target = "DIPROSES";
    } else if (
      data.status === "completed" &&
      (order.status === "DIPROSES" || order.status === "SIAP_DIAMBIL")
    ) {
      target = "SELESAI";
    } else if (
      (data.status === "cancelled" || data.status === "failed") &&
      (order.status === "MENGIRIM_KE_KOPSU" || order.status === "MENUNGGU_BAYAR_KOPSU")
    ) {
      target = "GAGAL_KOPSU";
    }

    if (!target) {
      await tx.order.update({ where: { id: orderId }, data: extraData });
      return order.status;
    }

    const moved = await transitionOrderStatus(tx, {
      orderId,
      toStatus: target,
      actorType,
      actorId,
      note: `Sinkron status Kopsu: ${data.status}`,
      extraData,
    });
    if (moved.transitioned) {
      await enqueueOrderNotifications(tx, { orderId, toStatus: target });
    }
    return target;
  });

  await dispatchPendingNotifications({ orderId });
  return nextStatus;
}
