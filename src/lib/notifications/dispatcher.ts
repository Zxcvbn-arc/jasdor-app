import { prisma } from "@/lib/prisma";
import { getFulfillmentSettings, getNotificationSettings } from "@/lib/settingsServer";
import type { OrderStatusValue } from "@/lib/orderState";
import {
  buildDedupeKey,
  buildTelegramAdminMessage,
  buildWhatsAppCustomerMessage,
  computeNextRetryDate,
  MAX_NOTIFICATION_ATTEMPTS,
  normalizeWhatsAppNumber,
  type NotificationOrderContext,
} from "./templates";
import { getTelegramAdminChatIds, sendTelegramMessage } from "./telegram";
import { getWhatsAppProvider, sendWhatsAppMessage } from "./whatsapp";

export interface OutboxEnqueueTx {
  order: {
    findUnique: (args: {
      where: { id: bigint };
      select: {
        id: true;
        code: true;
        accessToken: true;
        status: true;
        merchantId: true;
        outletName: true;
        totalSellIdr: true;
        totalCostIdr: true;
        actualCostIdr: true;
        kopsuQueueNumber: true;
        kopsuErrorCode: true;
        kopsuErrorMessage: true;
        kopsuBillExpiresAt: true;
        expiresAt: true;
        customer: { select: { name: true; whatsapp: true } };
      };
    }) => Promise<{
      id: bigint;
      code: string;
      accessToken: string;
      status: string;
      merchantId: string;
      outletName: string;
      totalSellIdr: bigint;
      totalCostIdr: bigint;
      actualCostIdr: bigint | null;
      kopsuQueueNumber: string | null;
      kopsuErrorCode: string | null;
      kopsuErrorMessage: string | null;
      kopsuBillExpiresAt: Date | null;
      expiresAt: Date;
      customer: { name: string; whatsapp: string };
    } | null>;
  };
  notificationOutbox: {
    createMany: (args: {
      data: Array<{
        orderId: bigint;
        channel: "telegram" | "whatsapp";
        eventType: string;
        recipient: string;
        messageText: string;
        dedupeKey: string;
        status: "PENDING";
      }>;
      skipDuplicates?: boolean;
    }) => Promise<unknown>;
  };
}

/**
 * Enqueues Telegram admin and/or WhatsApp customer notifications inside an active DB transaction.
 * Uses `skipDuplicates: true` on `dedupeKey` so duplicate transitions never abort PostgreSQL transactions.
 */
export async function enqueueOrderNotifications(
  tx: OutboxEnqueueTx,
  params: {
    orderId: bigint;
    toStatus: OrderStatusValue;
  }
): Promise<void> {
  const [settings, fulfillment] = await Promise.all([
    getNotificationSettings(),
    getFulfillmentSettings(),
  ]);
  const telegramChatIds =
    settings.telegramEnabled && process.env.TELEGRAM_BOT_TOKEN?.trim()
      ? getTelegramAdminChatIds()
      : [];
  const waEnabled = settings.whatsappEnabled && getWhatsAppProvider() !== "disabled";

  if (telegramChatIds.length === 0 && !waEnabled) {
    return;
  }

  const order = await tx.order.findUnique({
    where: { id: params.orderId },
    select: {
      id: true,
      code: true,
      accessToken: true,
      status: true,
      merchantId: true,
      outletName: true,
      totalSellIdr: true,
      totalCostIdr: true,
      actualCostIdr: true,
      kopsuQueueNumber: true,
      kopsuErrorCode: true,
      kopsuErrorMessage: true,
      kopsuBillExpiresAt: true,
      expiresAt: true,
      customer: { select: { name: true, whatsapp: true } },
    },
  });
  if (!order) return;

  const ctx: NotificationOrderContext = {
    id: order.id,
    code: order.code,
    accessToken: order.accessToken,
    status: params.toStatus,
    merchantId: order.merchantId,
    outletName: order.outletName,
    customerName: order.customer.name,
    customerWhatsapp: order.customer.whatsapp,
    totalSellIdr: order.totalSellIdr,
    totalCostIdr: order.totalCostIdr,
    actualCostIdr: order.actualCostIdr,
    kopsuQueueNumber: order.kopsuQueueNumber,
    kopsuErrorCode: order.kopsuErrorCode,
    kopsuErrorMessage: order.kopsuErrorMessage,
    kopsuBillExpiresAt: order.kopsuBillExpiresAt,
    expiresAt: order.expiresAt,
    baseUrl: process.env.NEXT_PUBLIC_BASE_URL?.trim(),
    autoDispatchToKopsu: fulfillment.autoDispatchToKopsu,
  };

  const rows: Array<{
    orderId: bigint;
    channel: "telegram" | "whatsapp";
    eventType: string;
    recipient: string;
    messageText: string;
    dedupeKey: string;
    status: "PENDING";
  }> = [];

  if (telegramChatIds.length > 0) {
    const tgText = buildTelegramAdminMessage(ctx, params.toStatus);
    if (tgText) {
      for (const chatId of telegramChatIds) {
        rows.push({
          orderId: order.id,
          channel: "telegram",
          eventType: params.toStatus,
          recipient: chatId.slice(0, 128),
          messageText: tgText,
          dedupeKey: buildDedupeKey("telegram", order.id, params.toStatus, chatId),
          status: "PENDING",
        });
      }
    }
  }

  if (waEnabled) {
    const waTarget = normalizeWhatsAppNumber(order.customer.whatsapp);
    const waText = buildWhatsAppCustomerMessage(ctx, params.toStatus, {
      sendPendingPayment: settings.whatsappNotifyPendingPayment,
    });
    if (waTarget && waText) {
      rows.push({
        orderId: order.id,
        channel: "whatsapp",
        eventType: params.toStatus,
        recipient: waTarget.slice(0, 128),
        messageText: waText,
        dedupeKey: buildDedupeKey("whatsapp", order.id, params.toStatus),
        status: "PENDING",
      });
    }
  }

  if (rows.length > 0) {
    await tx.notificationOutbox.createMany({
      data: rows,
      skipDuplicates: true,
    });
  }
}

export interface DispatchReport {
  processed: number;
  sent: number;
  failed: number;
  skipped: number;
}

/**
 * Dispatches pending/retryable outbox notifications OUTSIDE any DB transaction.
 * Never throws; failures are persisted with exponential backoff for cron retry.
 */
export async function dispatchPendingNotifications(options?: {
  orderId?: bigint;
  limit?: number;
}): Promise<DispatchReport> {
  const report: DispatchReport = { processed: 0, sent: 0, failed: 0, skipped: 0 };
  const limit = options?.limit ?? 20;
  const now = new Date();

  let items;
  try {
    items = await prisma.notificationOutbox.findMany({
      where: {
        ...(options?.orderId !== undefined ? { orderId: options.orderId } : {}),
        status: { in: ["PENDING", "FAILED"] },
        attemptCount: { lt: MAX_NOTIFICATION_ATTEMPTS },
        nextRetryAt: { lte: now },
      },
      orderBy: { createdAt: "asc" },
      take: limit,
    });
  } catch {
    return report;
  }

  for (const item of items) {
    report.processed += 1;
    const nextAttempt = item.attemptCount + 1;

    try {
      if (item.channel === "telegram") {
        const res = await sendTelegramMessage({
          chatId: item.recipient,
          text: item.messageText,
        });
        if (res.ok) {
          await prisma.notificationOutbox.update({
            where: { id: item.id },
            data: {
              status: "SENT",
              attemptCount: nextAttempt,
              providerId: res.providerId ?? null,
              lastError: null,
              sentAt: new Date(),
            },
          });
          report.sent += 1;
        } else {
          await prisma.notificationOutbox.update({
            where: { id: item.id },
            data: {
              status: "FAILED",
              attemptCount: nextAttempt,
              lastError: (res.error || "Telegram gagal").slice(0, 255),
              nextRetryAt: computeNextRetryDate(nextAttempt),
            },
          });
          report.failed += 1;
        }
      } else {
        const res = await sendWhatsAppMessage({
          to: item.recipient,
          text: item.messageText,
        });
        if (res.skipped) {
          await prisma.notificationOutbox.update({
            where: { id: item.id },
            data: {
              status: "SKIPPED",
              attemptCount: nextAttempt,
              lastError: res.error?.slice(0, 255) ?? "WA_PROVIDER=disabled",
            },
          });
          report.skipped += 1;
        } else if (res.ok) {
          await prisma.notificationOutbox.update({
            where: { id: item.id },
            data: {
              status: "SENT",
              attemptCount: nextAttempt,
              providerId: res.providerId ?? null,
              lastError: null,
              sentAt: new Date(),
            },
          });
          report.sent += 1;
        } else {
          await prisma.notificationOutbox.update({
            where: { id: item.id },
            data: {
              status: "FAILED",
              attemptCount: nextAttempt,
              lastError: (res.error || "WhatsApp gagal").slice(0, 255),
              nextRetryAt: computeNextRetryDate(nextAttempt),
            },
          });
          report.failed += 1;
        }
      }
    } catch (err) {
      report.failed += 1;
      try {
        await prisma.notificationOutbox.update({
          where: { id: item.id },
          data: {
            status: "FAILED",
            attemptCount: nextAttempt,
            lastError: (err instanceof Error ? err.message : "Dispatch exception").slice(0, 255),
            nextRetryAt: computeNextRetryDate(nextAttempt),
          },
        });
      } catch {
        // Ignore DB error during error logging
      }
    }
  }

  return report;
}
