import { fetchKopsuShop, getClientIp } from "@/lib/kopsuServer";
import {
  getAdminSession,
  invalidCsrfResponse,
  unauthorizedAdminResponse,
  verifyAdminCsrf,
} from "@/lib/adminAuth";

const IDEMPOTENCY_PATTERN = /^[a-zA-Z0-9._:-]{1,64}$/;

export async function GET(request: Request) {
  const session = await getAdminSession(request);
  if (!session) {
    return unauthorizedAdminResponse();
  }

  const result = await fetchKopsuShop("GET", "/shop/orders", {
    visitorIp: getClientIp(request),
    timeoutMs: 15000,
  });

  return Response.json(result.data, {
    status: result.status,
    headers: result.retryAfter ? { "Retry-After": result.retryAfter } : {},
  });
}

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

  const idempotencyKey =
    request.headers.get("idempotency-key")?.trim() ||
    (typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim() : "");

  if (!idempotencyKey || !IDEMPOTENCY_PATTERN.test(idempotencyKey)) {
    return Response.json(
      {
        error: {
          code: "invalid_idempotency_key",
          message: "Idempotency-Key wajib diisi (1-64 karakter: huruf, angka, . _ : -).",
        },
      },
      { status: 400 }
    );
  }

  const payload = { ...body };
  delete payload.idempotencyKey;

  const result = await fetchKopsuShop("POST", "/shop/orders", {
    body: payload,
    idempotencyKey,
    visitorIp: getClientIp(request),
    timeoutMs: 60000,
  });

  return Response.json(result.data, {
    status: result.status,
    headers: result.retryAfter ? { "Retry-After": result.retryAfter } : {},
  });
}
