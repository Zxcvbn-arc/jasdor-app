import { fetchKopsuShop, getClientIp } from "@/lib/kopsuServer";
import { getAdminSession, unauthorizedAdminResponse } from "@/lib/adminAuth";

const ACCOUNT_ID_PATTERN = /^acc_[a-zA-Z0-9_-]{1,60}$/;
const OUTLET_ID_PATTERN = /^[a-zA-Z0-9_.-]{1,64}$/;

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

  const url = new URL(request.url);
  const outletId = url.searchParams.get("outlet_id")?.trim() || "";
  const params = new URLSearchParams();
  if (outletId) {
    if (!OUTLET_ID_PATTERN.test(outletId)) {
      return Response.json(
        { error: { code: "outlet_not_found", message: "Format ID outlet tidak valid." } },
        { status: 400 }
      );
    }
    params.set("outlet_id", outletId);
  }

  const path = `/shop/accounts/${encodeURIComponent(accountId)}/vouchers${
    params.size ? `?${params.toString()}` : ""
  }`;
  const result = await fetchKopsuShop("GET", path, {
    visitorIp: getClientIp(request),
    timeoutMs: 15000,
  });

  return Response.json(result.data, {
    status: result.status,
    headers: result.retryAfter ? { "Retry-After": result.retryAfter } : {},
  });
}
