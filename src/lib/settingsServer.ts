import { prisma } from "@/lib/prisma";
import {
  DEFAULT_MARKUP_PERCENT,
  DEFAULT_QRIS_FEE_BPS,
  validateMarkupPercent,
} from "@/lib/pricing";

export interface PricingSettings {
  markupPercent: number;
  qrisFeeBps: number;
}

export interface NotificationSettings {
  telegramEnabled: boolean;
  whatsappEnabled: boolean;
  whatsappNotifyPendingPayment: boolean;
}

export interface FulfillmentSettings {
  autoDispatchToKopsu: boolean;
}

export interface VoucherCacheSettings {
  ttlHours: number;
}

export const DEFAULT_VOUCHER_CACHE_TTL_HOURS = 4;
export const MIN_VOUCHER_CACHE_TTL_HOURS = 1;
export const MAX_VOUCHER_CACHE_TTL_HOURS = 24;

// shortcut: 15s in-memory cache per process; cleared explicitly on admin settings update.
let cachedSettings: { value: PricingSettings; until: number } | null = null;
let cachedNotifSettings: { value: NotificationSettings; until: number } | null = null;
let cachedFulfillmentSettings: { value: FulfillmentSettings; until: number } | null = null;
let cachedVoucherCacheSettings: { value: VoucherCacheSettings; until: number } | null = null;

function envMarkupDefault(): number {
  try {
    return validateMarkupPercent(process.env.DEFAULT_MARKUP_PERCENT ?? DEFAULT_MARKUP_PERCENT);
  } catch {
    return DEFAULT_MARKUP_PERCENT;
  }
}

function envFeeBpsDefault(): number {
  const num = Number(process.env.QRIS_FEE_BPS ?? DEFAULT_QRIS_FEE_BPS);
  if (!Number.isInteger(num) || num < 0 || num > 5000) return DEFAULT_QRIS_FEE_BPS;
  return num;
}

export function clearPricingSettingsCache(): void {
  cachedSettings = null;
  cachedNotifSettings = null;
  cachedFulfillmentSettings = null;
  cachedVoucherCacheSettings = null;
}

function parseBoolEnv(raw: string | undefined, fallback: boolean): boolean {
  if (!raw) return fallback;
  const v = raw.trim().toLowerCase();
  if (v === "true" || v === "1") return true;
  if (v === "false" || v === "0") return false;
  return fallback;
}

export async function getNotificationSettings(): Promise<NotificationSettings> {
  const now = Date.now();
  if (cachedNotifSettings && cachedNotifSettings.until > now) {
    return cachedNotifSettings.value;
  }

  let telegramEnabled = parseBoolEnv(process.env.TELEGRAM_NOTIFICATIONS_ENABLED, true);
  let whatsappEnabled = parseBoolEnv(process.env.WA_NOTIFICATIONS_ENABLED, true);
  let whatsappNotifyPendingPayment = false;

  try {
    const rows = await prisma.setting.findMany({
      where: {
        settingKey: {
          in: [
            "telegram_notifications_enabled",
            "whatsapp_notifications_enabled",
            "whatsapp_notify_pending_payment",
          ],
        },
      },
    });
    for (const row of rows) {
      if (row.settingKey === "telegram_notifications_enabled") {
        telegramEnabled = row.settingValue === "true";
      } else if (row.settingKey === "whatsapp_notifications_enabled") {
        whatsappEnabled = row.settingValue === "true";
      } else if (row.settingKey === "whatsapp_notify_pending_payment") {
        whatsappNotifyPendingPayment = row.settingValue === "true";
      }
    }
  } catch {
    // Fallback to env defaults when DB is temporarily unreachable
  }

  const value: NotificationSettings = {
    telegramEnabled,
    whatsappEnabled,
    whatsappNotifyPendingPayment,
  };
  cachedNotifSettings = { value, until: now + 15_000 };
  return value;
}

export async function getFulfillmentSettings(): Promise<FulfillmentSettings> {
  const now = Date.now();
  if (cachedFulfillmentSettings && cachedFulfillmentSettings.until > now) {
    return cachedFulfillmentSettings.value;
  }

  let autoDispatchToKopsu = parseBoolEnv(process.env.KOPSU_AUTO_DISPATCH, true);

  try {
    const row = await prisma.setting.findUnique({
      where: { settingKey: "kopsu_auto_dispatch" },
    });
    if (row) {
      autoDispatchToKopsu = row.settingValue === "true";
    }
  } catch {
    // Fallback to env default when DB is temporarily unreachable
  }

  const value: FulfillmentSettings = { autoDispatchToKopsu };
  cachedFulfillmentSettings = { value, until: now + 15_000 };
  return value;
}

export async function getPricingSettings(): Promise<PricingSettings> {
  const now = Date.now();
  if (cachedSettings && cachedSettings.until > now) {
    return cachedSettings.value;
  }

  let markupPercent = envMarkupDefault();
  let qrisFeeBps = envFeeBpsDefault();

  try {
    const rows = await prisma.setting.findMany({
      where: { settingKey: { in: ["markup_percent", "qris_fee_bps"] } },
    });
    for (const row of rows) {
      if (row.settingKey === "markup_percent") {
        try {
          markupPercent = validateMarkupPercent(row.settingValue);
        } catch {
          // keep fallback
        }
      }
      if (row.settingKey === "qris_fee_bps") {
        const parsed = Number(row.settingValue);
        if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 5000) {
          qrisFeeBps = parsed;
        }
      }
    }
  } catch {
    // Fallback to env defaults when DB is temporarily unreachable
  }

  const value: PricingSettings = { markupPercent, qrisFeeBps };
  cachedSettings = { value, until: now + 15_000 };
  return value;
}

export async function getVoucherCacheSettings(): Promise<VoucherCacheSettings> {
  const now = Date.now();
  if (cachedVoucherCacheSettings && cachedVoucherCacheSettings.until > now) {
    return cachedVoucherCacheSettings.value;
  }

  let ttlHours = DEFAULT_VOUCHER_CACHE_TTL_HOURS;
  try {
    const row = await prisma.setting.findUnique({
      where: { settingKey: "voucher_cache_ttl_hours" },
    });
    if (row) {
      const parsed = Number(row.settingValue);
      if (
        Number.isInteger(parsed) &&
        parsed >= MIN_VOUCHER_CACHE_TTL_HOURS &&
        parsed <= MAX_VOUCHER_CACHE_TTL_HOURS
      ) {
        ttlHours = parsed;
      }
    }
  } catch {
    // Fallback to default when DB is temporarily unreachable
  }

  const value: VoucherCacheSettings = { ttlHours };
  cachedVoucherCacheSettings = { value, until: now + 15_000 };
  return value;
}
