import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/kopsuServer";
import {
  getAdminSession,
  invalidCsrfResponse,
  logAdminAudit,
  unauthorizedAdminResponse,
  verifyAdminCsrf,
} from "@/lib/adminAuth";
import {
  calculateSellPriceIdr,
  doesMarkupCoverGatewayFee,
  validateMarkupPercent,
} from "@/lib/pricing";
import {
  clearPricingSettingsCache,
  getFulfillmentSettings,
  getNotificationSettings,
  getPricingSettings,
  type FulfillmentSettings,
  type NotificationSettings,
} from "@/lib/settingsServer";
import { isTelegramConfigured } from "@/lib/notifications/telegram";
import { getWhatsAppProvider, isWhatsAppConfigured } from "@/lib/notifications/whatsapp";

const EXAMPLE_COSTS = [15000, 17000, 20000, 25000, 32000];

function buildPreview(
  markupPercent: number,
  qrisFeeBps: number,
  notifications: NotificationSettings,
  fulfillment: FulfillmentSettings
) {
  return {
    markupPercent,
    qrisFeeBps,
    autoDispatchToKopsu: fulfillment.autoDispatchToKopsu,
    feeCoverage: doesMarkupCoverGatewayFee(markupPercent, qrisFeeBps),
    examples: EXAMPLE_COSTS.map((cost) => ({
      costIdr: cost,
      sellIdr: calculateSellPriceIdr(cost, markupPercent),
    })),
    notifications: {
      ...notifications,
      telegramConfigured: isTelegramConfigured(),
      whatsappProvider: getWhatsAppProvider(),
      whatsappConfigured: isWhatsAppConfigured(),
    },
  };
}

export async function GET(request: Request) {
  const session = await getAdminSession(request);
  if (!session) return unauthorizedAdminResponse();

  const [settings, notifications, fulfillment] = await Promise.all([
    getPricingSettings(),
    getNotificationSettings(),
    getFulfillmentSettings(),
  ]);
  return Response.json(buildPreview(settings.markupPercent, settings.qrisFeeBps, notifications, fulfillment));
}

export async function PATCH(request: Request) {
  const session = await getAdminSession(request);
  if (!session) return unauthorizedAdminResponse();
  if (!verifyAdminCsrf(request, session)) return invalidCsrfResponse();

  let body: {
    markupPercent?: unknown;
    qrisFeeBps?: unknown;
    telegramEnabled?: unknown;
    whatsappEnabled?: unknown;
    whatsappNotifyPendingPayment?: unknown;
    autoDispatchToKopsu?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: { code: "invalid_json", message: "Body bukan JSON yang valid." } }, { status: 400 });
  }

  let markupPercent: number;
  try {
    markupPercent = validateMarkupPercent(body.markupPercent);
  } catch (err) {
    return Response.json(
      { error: { code: "invalid_markup", message: err instanceof Error ? err.message : "Markup tidak valid." } },
      { status: 400 }
    );
  }

  const [current, currentNotif, currentFulfillment] = await Promise.all([
    getPricingSettings(),
    getNotificationSettings(),
    getFulfillmentSettings(),
  ]);
  let qrisFeeBps = current.qrisFeeBps;
  if (body.qrisFeeBps !== undefined) {
    const parsed = Number(body.qrisFeeBps);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 5000) {
      return Response.json(
        { error: { code: "invalid_fee", message: "Biaya gateway (bps) harus bilangan bulat 0–5000." } },
        { status: 400 }
      );
    }
    qrisFeeBps = parsed;
  }

  const telegramEnabled =
    typeof body.telegramEnabled === "boolean"
      ? body.telegramEnabled
      : currentNotif.telegramEnabled;
  const whatsappEnabled =
    typeof body.whatsappEnabled === "boolean"
      ? body.whatsappEnabled
      : currentNotif.whatsappEnabled;
  const whatsappNotifyPendingPayment =
    typeof body.whatsappNotifyPendingPayment === "boolean"
      ? body.whatsappNotifyPendingPayment
      : currentNotif.whatsappNotifyPendingPayment;
  const autoDispatchToKopsu =
    typeof body.autoDispatchToKopsu === "boolean"
      ? body.autoDispatchToKopsu
      : currentFulfillment.autoDispatchToKopsu;

  await prisma.$transaction([
    prisma.setting.upsert({
      where: { settingKey: "markup_percent" },
      update: { settingValue: String(markupPercent), updatedBy: session.adminId },
      create: { settingKey: "markup_percent", settingValue: String(markupPercent), updatedBy: session.adminId },
    }),
    prisma.setting.upsert({
      where: { settingKey: "qris_fee_bps" },
      update: { settingValue: String(qrisFeeBps), updatedBy: session.adminId },
      create: { settingKey: "qris_fee_bps", settingValue: String(qrisFeeBps), updatedBy: session.adminId },
    }),
    prisma.setting.upsert({
      where: { settingKey: "telegram_notifications_enabled" },
      update: { settingValue: String(telegramEnabled), updatedBy: session.adminId },
      create: { settingKey: "telegram_notifications_enabled", settingValue: String(telegramEnabled), updatedBy: session.adminId },
    }),
    prisma.setting.upsert({
      where: { settingKey: "whatsapp_notifications_enabled" },
      update: { settingValue: String(whatsappEnabled), updatedBy: session.adminId },
      create: { settingKey: "whatsapp_notifications_enabled", settingValue: String(whatsappEnabled), updatedBy: session.adminId },
    }),
    prisma.setting.upsert({
      where: { settingKey: "whatsapp_notify_pending_payment" },
      update: { settingValue: String(whatsappNotifyPendingPayment), updatedBy: session.adminId },
      create: { settingKey: "whatsapp_notify_pending_payment", settingValue: String(whatsappNotifyPendingPayment), updatedBy: session.adminId },
    }),
    prisma.setting.upsert({
      where: { settingKey: "kopsu_auto_dispatch" },
      update: { settingValue: String(autoDispatchToKopsu), updatedBy: session.adminId },
      create: { settingKey: "kopsu_auto_dispatch", settingValue: String(autoDispatchToKopsu), updatedBy: session.adminId },
    }),
  ]);

  clearPricingSettingsCache();

  await logAdminAudit({
    adminId: session.adminId,
    action: "update_pricing_settings",
    targetType: "settings",
    targetId: "markup_percent",
    meta: {
      markupPercent,
      qrisFeeBps,
      telegramEnabled,
      whatsappEnabled,
      whatsappNotifyPendingPayment,
      autoDispatchToKopsu,
    },
    ipAddress: getClientIp(request),
  });

  return Response.json(
    buildPreview(
      markupPercent,
      qrisFeeBps,
      {
        telegramEnabled,
        whatsappEnabled,
        whatsappNotifyPendingPayment,
      },
      { autoDispatchToKopsu }
    )
  );
}
