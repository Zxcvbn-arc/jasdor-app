import { fetchKopsuShop, getClientIp } from "@/lib/kopsuServer";
import { getAdminSession, unauthorizedAdminResponse } from "@/lib/adminAuth";

const ACCOUNT_ID_PATTERN = /^acc_[a-zA-Z0-9_-]{1,60}$/;

export async function GET(
  request: Request,
  context: { params: Promise<{ accountId: string }> }
) {
  const session = await getAdminSession(request);
  if (!session) {
    return unauthorizedAdminResponse();
  }

  const { accountId } = await context.params;
  if (!ACCOUNT_ID_PATTERN.test(accountId)) {
    return Response.json(
      { error: { code: "account_not_found", message: "Format ID akun tidak valid." } },
      { status: 400 }
    );
  }

  const result = await fetchKopsuShop(
    "GET",
    `/shop/accounts/${encodeURIComponent(accountId)}`,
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
