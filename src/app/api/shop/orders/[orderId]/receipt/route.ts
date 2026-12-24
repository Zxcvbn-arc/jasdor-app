import { fetchKopsuShop, getClientIp } from "@/lib/kopsuServer";
import { getAdminSession, unauthorizedAdminResponse } from "@/lib/adminAuth";

const ORDER_ID_PATTERN = /^odr_[a-zA-Z0-9_-]{1,60}$/;

export async function GET(
  request: Request,
  context: { params: Promise<{ orderId: string }> }
) {
  const session = await getAdminSession(request);
  if (!session) {
    return unauthorizedAdminResponse();
  }

  const { orderId } = await context.params;
  if (!ORDER_ID_PATTERN.test(orderId)) {
    return Response.json(
      { error: { code: "order_not_found", message: "Format ID order tidak valid." } },
      { status: 400 }
    );
  }

  const result = await fetchKopsuShop(
    "GET",
    `/shop/orders/${encodeURIComponent(orderId)}/receipt`,
    {
      visitorIp: getClientIp(request),
      timeoutMs: 15000,
    }
  );

  return Response.json(result.data, {
    status: result.status,
    headers: result.retryAfter ? { "Retry-After": result.retryAfter } : {},
  });
}
