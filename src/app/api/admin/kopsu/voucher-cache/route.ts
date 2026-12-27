import { getAdminSession, unauthorizedAdminResponse } from "@/lib/adminAuth";
import { getVoucherCacheSettings } from "@/lib/settingsServer";
import { getAllMerchantVoucherCaches } from "@/lib/voucherCache";

export async function GET(request: Request) {
  const session = await getAdminSession(request);
  if (!session) return unauthorizedAdminResponse();

  const [caches, settings] = await Promise.all([
    getAllMerchantVoucherCaches(),
    getVoucherCacheSettings(),
  ]);

  return Response.json({
    ttlHours: settings.ttlHours,
    caches: caches.map((c) => ({
      ...c,
      validUntil: c.validUntil ? new Date(c.validUntil).toISOString() : null,
      fetchedAt: c.fetchedAt.toISOString(),
      expiresAt: c.expiresAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    })),
  });
}
