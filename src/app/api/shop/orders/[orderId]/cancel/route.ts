import { fetchKopsuShop, getClientIp } from "@/lib/kopsuServer";
import {
  getAdminSession,
  invalidCsrfResponse,
  logAdminAudit,
  unauthorizedAdminResponse,
  verifyAdminCsrf,
} from "@/lib/adminAuth";

const ORDER_ID_PATTERN = /^odr_[a-zA-Z0-9_-]{1,60}$/;

export async function POST(
  request: Request,
  context: { params: Promise<{ orderId: string }> }
) {
  const session = await getAdminSession(request);
  if (!session) {
    return unauthorizedAdminResponse();
  }
  if (!verifyAdminCsrf(request, session)) {
    return invalidCsrfResponse();
  }

  const { orderId } = await context.params;
  if (!ORDER_ID_PATTERN.test(orderId)) {
    return Response.json(
      { error: { code: "order_not_found", message: "Format ID order tidak valid." } },
      { status: 400 }
    );
  }

  const ip = getClientIp(request);
  const result = await fetchKopsuShop(
    "POST",
    `/shop/orders/${encodeURIComponent(orderId)}/cancel`,
    {
      visitorIp: ip,
      timeoutMs: 20000,
    }
  );

  await logAdminAudit({
    adminId: session.adminId,
    action: "kopsu_cancel_order",
    targetType: "kopsu_order",
    targetId: orderId,
    meta: { status: result.status },
    ipAddress: ip,
  });

  return Response.json(result.data, {
    status: result.status,
    headers: result.retryAfter ? { "Retry-After": result.retryAfter } : {},
  });
}
