import { fetchKopsuShop, getClientIp } from "@/lib/kopsuServer";
import {
  getAdminSession,
  invalidCsrfResponse,
  unauthorizedAdminResponse,
  verifyAdminCsrf,
} from "@/lib/adminAuth";

export async function POST(request: Request) {
  const session = await getAdminSession(request);
  if (!session) {
    return unauthorizedAdminResponse();
  }
  if (!verifyAdminCsrf(request, session)) {
    return invalidCsrfResponse();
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

  const result = await fetchKopsuShop("POST", "/shop/quote", {
    body: { ...body, fresh: true },
    visitorIp: getClientIp(request),
    timeoutMs: 30000,
  });

  return Response.json(result.data, {
    status: result.status,
    headers: result.retryAfter ? { "Retry-After": result.retryAfter } : {},
  });
}
