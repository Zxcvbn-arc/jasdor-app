import { fetchKopsuShop, getClientIp } from "@/lib/kopsuServer";
import { getAdminSession, unauthorizedAdminResponse } from "@/lib/adminAuth";

export async function GET(request: Request) {
  const session = await getAdminSession(request);
  if (!session) {
    return unauthorizedAdminResponse();
  }

  const result = await fetchKopsuShop("GET", "/shop", {
    visitorIp: getClientIp(request),
    timeoutMs: 15000,
  });

  return Response.json(result.data, {
    status: result.status,
    headers: result.retryAfter ? { "Retry-After": result.retryAfter } : {},
  });
}
