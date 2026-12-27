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
  clearPricingSettingsCache,
  MAX_VOUCHER_CACHE_TTL_HOURS,
  MIN_VOUCHER_CACHE_TTL_HOURS,
} from "@/lib/settingsServer";
import { parseConservativeVoucherName } from "@/lib/pricing";

const VALID_MERCHANTS = new Set(["kopken", "tomoro", "janjiw", "fore", "chagee", "mixue"]);

function parseOptionalPositiveInt(val: unknown): number | null | "invalid" {
  if (val === null || val === undefined || val === "") return null;
  const num = Number(val);
  if (!Number.isInteger(num) || num <= 0) return "invalid";
  return num;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ merchant: string }> }
) {
  const session = await getAdminSession(request);
  if (!session) return unauthorizedAdminResponse();
  if (!verifyAdminCsrf(request, session)) return invalidCsrfResponse();

  const { merchant } = await context.params;
  if (!VALID_MERCHANTS.has(merchant)) {
    return Response.json(
      { error: { code: "merchant_not_found", message: "Merchant tidak valid." } },
      { status: 400 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: { code: "invalid_json", message: "Body bukan JSON yang valid." } },
      { status: 400 }
    );
  }

  const useVoucherPricing =
    typeof body.useVoucherPricing === "boolean" ? body.useVoucherPricing : undefined;

  let adminDiscountType: string | null | undefined;
  if (body.adminDiscountType !== undefined) {
    if (body.adminDiscountType === null || body.adminDiscountType === "") {
      adminDiscountType = null;
    } else if (body.adminDiscountType === "fixed" || body.adminDiscountType === "percent") {
      adminDiscountType = body.adminDiscountType;
    } else {
      return Response.json(
        { error: { code: "invalid_discount_type", message: "Tipe diskon harus fixed, percent, atau kosong." } },
        { status: 400 }
      );
    }
  }

  const adminDiscountValue =
    body.adminDiscountValue !== undefined ? parseOptionalPositiveInt(body.adminDiscountValue) : undefined;
  const adminMaxDiscountIdr =
    body.adminMaxDiscountIdr !== undefined ? parseOptionalPositiveInt(body.adminMaxDiscountIdr) : undefined;
  const adminMinOrderIdr =
    body.adminMinOrderIdr !== undefined ? parseOptionalPositiveInt(body.adminMinOrderIdr) : undefined;

  if (adminDiscountValue === "invalid" || adminMaxDiscountIdr === "invalid" || adminMinOrderIdr === "invalid") {
    return Response.json(
      { error: { code: "invalid_discount_value", message: "Nilai diskon/batas harus berupa bilangan bulat positif." } },
      { status: 400 }
    );
  }

  if (
    adminDiscountType === "percent" &&
    typeof adminDiscountValue === "number" &&
    adminDiscountValue > 90
  ) {
    return Response.json(
      { error: { code: "invalid_discount_value", message: "Diskon persen override maksimal 90%." } },
      { status: 400 }
    );
  }

  let ttlHoursToSave: number | undefined;
  if (body.ttlHours !== undefined) {
    const parsedTtl = Number(body.ttlHours);
    if (
      !Number.isInteger(parsedTtl) ||
      parsedTtl < MIN_VOUCHER_CACHE_TTL_HOURS ||
      parsedTtl > MAX_VOUCHER_CACHE_TTL_HOURS
    ) {
      return Response.json(
        {
          error: {
            code: "invalid_ttl",
            message: `TTL cache harus bilangan bulat ${MIN_VOUCHER_CACHE_TTL_HOURS}–${MAX_VOUCHER_CACHE_TTL_HOURS} jam.`,
          },
        },
        { status: 400 }
      );
    }
    ttlHoursToSave = parsedTtl;
  }

  const existing = await prisma.merchantVoucherCache.findUnique({
    where: { merchantId: merchant },
  });

  const nextType = adminDiscountType !== undefined ? adminDiscountType : existing?.adminDiscountType ?? null;
  const nextVal = adminDiscountValue !== undefined ? adminDiscountValue : existing?.adminDiscountValue ?? null;
  const nextMax = adminMaxDiscountIdr !== undefined ? adminMaxDiscountIdr : existing?.adminMaxDiscountIdr ?? null;
  const nextMin = adminMinOrderIdr !== undefined ? adminMinOrderIdr : existing?.adminMinOrderIdr ?? null;
  const nextUseVoucher =
    useVoucherPricing !== undefined ? useVoucherPricing : existing?.useVoucherPricing ?? true;

  const hasOverride =
    (nextType === "fixed" || nextType === "percent") &&
    typeof nextVal === "number" &&
    nextVal > 0;

  let nextSource = existing?.source ?? "none";
  if (hasOverride) {
    nextSource = "admin_override";
  } else if (existing?.voucherName && parseConservativeVoucherName(existing.voucherName)) {
    nextSource = "auto_parsed";
  } else {
    nextSource = "none";
  }

  const now = new Date();
  const updated = await prisma.merchantVoucherCache.upsert({
    where: { merchantId: merchant },
    update: {
      useVoucherPricing: nextUseVoucher,
      adminDiscountType: hasOverride ? nextType : null,
      adminDiscountValue: hasOverride ? nextVal : null,
      adminMaxDiscountIdr: hasOverride ? nextMax : null,
      adminMinOrderIdr: hasOverride ? nextMin : null,
      source: nextSource,
      ...(merchant === "fore" && hasOverride ? { usable: true } : {}),
    },
    create: {
      merchantId: merchant,
      useVoucherPricing: nextUseVoucher,
      adminDiscountType: hasOverride ? nextType : null,
      adminDiscountValue: hasOverride ? nextVal : null,
      adminMaxDiscountIdr: hasOverride ? nextMax : null,
      adminMinOrderIdr: hasOverride ? nextMin : null,
      usable: merchant === "fore" && hasOverride,
      source: nextSource,
      expiresAt: new Date(now.getTime() + 4 * 60 * 60 * 1000),
    },
  });

  if (ttlHoursToSave !== undefined) {
    await prisma.setting.upsert({
      where: { settingKey: "voucher_cache_ttl_hours" },
      update: { settingValue: String(ttlHoursToSave), updatedBy: session.adminId },
      create: {
        settingKey: "voucher_cache_ttl_hours",
        settingValue: String(ttlHoursToSave),
        updatedBy: session.adminId,
      },
    });
    clearPricingSettingsCache();
  }

  await logAdminAudit({
    adminId: session.adminId,
    action: "update_voucher_cache",
    targetType: "merchant_voucher_cache",
    targetId: merchant,
    meta: {
      useVoucherPricing: nextUseVoucher,
      adminDiscountType: updated.adminDiscountType,
      adminDiscountValue: updated.adminDiscountValue,
      ttlHours: ttlHoursToSave,
    },
    ipAddress: getClientIp(request),
  });

  return Response.json({
    cache: {
      ...updated,
      validUntil: updated.validUntil ? updated.validUntil.toISOString() : null,
      fetchedAt: updated.fetchedAt.toISOString(),
      expiresAt: updated.expiresAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    },
  });
}
