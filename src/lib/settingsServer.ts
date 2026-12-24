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

// shortcut: 15s in-memory cache per process; cleared explicitly on admin settings update.
let cachedSettings: { value: PricingSettings; until: number } | null = null;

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
