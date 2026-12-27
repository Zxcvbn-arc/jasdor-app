import { getClientIp } from "@/lib/kopsuServer";
import {
  getAdminSession,
  invalidCsrfResponse,
  logAdminAudit,
  unauthorizedAdminResponse,
  verifyAdminCsrf,
} from "@/lib/adminAuth";
import { getOrRefreshMerchantVoucherCache } from "@/lib/voucherCache";

const VALID_MERCHANTS = new Set(["kopken", "tomoro", "janjiw", "fore", "chagee", "mixue"]);

export async function POST(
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

  const ip = getClientIp(request);
  const refreshed = await getOrRefreshMerchantVoucherCache(merchant, {
    force: true,
    visitorIp: ip,
  });

  await logAdminAudit({
    adminId: session.adminId,
    action: "refresh_voucher_cache",
    targetType: "merchant_voucher_cache",
    targetId: merchant,
    meta: {
      usable: refreshed.usable,
      source: refreshed.source,
      lastError: refreshed.lastError,
    },
    ipAddress: ip,
  });

  return Response.json({
    cache: {
      ...refreshed,
      validUntil: refreshed.validUntil ? new Date(refreshed.validUntil).toISOString() : null,
      fetchedAt: refreshed.fetchedAt.toISOString(),
      expiresAt: refreshed.expiresAt.toISOString(),
      updatedAt: refreshed.updatedAt.toISOString(),
    },
  });
}
