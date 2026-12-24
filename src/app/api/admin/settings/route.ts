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
import { clearPricingSettingsCache, getPricingSettings } from "@/lib/settingsServer";

const EXAMPLE_COSTS = [15000, 17000, 20000, 25000, 32000];

function buildPreview(markupPercent: number, qrisFeeBps: number) {
  return {
    markupPercent,
    qrisFeeBps,
    feeCoverage: doesMarkupCoverGatewayFee(markupPercent, qrisFeeBps),
    examples: EXAMPLE_COSTS.map((cost) => ({
      costIdr: cost,
      sellIdr: calculateSellPriceIdr(cost, markupPercent),
    })),
  };
}

export async function GET(request: Request) {
  const session = await getAdminSession(request);
  if (!session) return unauthorizedAdminResponse();

  const settings = await getPricingSettings();
  return Response.json(buildPreview(settings.markupPercent, settings.qrisFeeBps));
}

export async function PATCH(request: Request) {
  const session = await getAdminSession(request);
  if (!session) return unauthorizedAdminResponse();
  if (!verifyAdminCsrf(request, session)) return invalidCsrfResponse();

  let body: { markupPercent?: unknown; qrisFeeBps?: unknown };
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

  const current = await getPricingSettings();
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
  ]);

  clearPricingSettingsCache();

  await logAdminAudit({
    adminId: session.adminId,
    action: "update_pricing_settings",
    targetType: "settings",
    targetId: "markup_percent",
    meta: { markupPercent, qrisFeeBps },
    ipAddress: getClientIp(request),
  });

  return Response.json(buildPreview(markupPercent, qrisFeeBps));
}
