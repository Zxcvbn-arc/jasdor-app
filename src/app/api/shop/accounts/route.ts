import { fetchKopsuShop, getClientIp } from "@/lib/kopsuServer";
import {
  getAdminSession,
  invalidCsrfResponse,
  logAdminAudit,
  unauthorizedAdminResponse,
  verifyAdminCsrf,
} from "@/lib/adminAuth";

const MERCHANT_PATTERN = /^[a-z0-9_-]{2,32}$/;
const IDEMPOTENCY_PATTERN = /^[a-zA-Z0-9._:-]{1,64}$/;

export async function GET(request: Request) {
  const session = await getAdminSession(request);
  if (!session) {
    return unauthorizedAdminResponse();
  }

  const url = new URL(request.url);
  const merchant = url.searchParams.get("merchant")?.trim() || "";
  const limitRaw = url.searchParams.get("limit")?.trim() || "";
  const offsetRaw = url.searchParams.get("offset")?.trim() || "";

  const params = new URLSearchParams();
  if (merchant) {
    if (!MERCHANT_PATTERN.test(merchant)) {
      return Response.json(
        { error: { code: "merchant_not_found", message: "Format ID merchant tidak valid." } },
        { status: 400 }
      );
    }
    params.set("merchant", merchant);
  }
  if (limitRaw) {
    const limit = Number(limitRaw);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      return Response.json(
        { error: { code: "invalid_limit", message: "Parameter limit harus 1–100." } },
        { status: 400 }
      );
    }
    params.set("limit", String(limit));
  }
  if (offsetRaw) {
    const offset = Number(offsetRaw);
    if (!Number.isInteger(offset) || offset < 0) {
      return Response.json(
        { error: { code: "invalid_offset", message: "Parameter offset harus >= 0." } },
        { status: 400 }
      );
    }
    params.set("offset", String(offset));
  }

  const path = `/shop/accounts${params.size ? `?${params.toString()}` : ""}`;
  const result = await fetchKopsuShop("GET", path, {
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

  const merchant = typeof body.merchant === "string" ? body.merchant.trim() : "";
  if (!MERCHANT_PATTERN.test(merchant)) {
    return Response.json(
      { error: { code: "merchant_not_found", message: "Merchant wajib dipilih." } },
      { status: 400 }
    );
  }
  if (merchant === "fore") {
    return Response.json(
      { error: { code: "no_account_needed", message: "Fore Coffee tidak membutuhkan akun." } },
      { status: 400 }
    );
  }

  const payload: Record<string, unknown> = { merchant };

  if (typeof body.name === "string" && body.name.trim()) {
    const cleanName = body.name.trim();
    if (!/^[a-zA-Z\s]{2,20}$/.test(cleanName)) {
      return Response.json(
        { error: { code: "invalid_name", message: "Nama akun harus huruf saja (2–20 karakter)." } },
        { status: 400 }
      );
    }
    payload.name = cleanName;
  }

  if (body.qty !== undefined) {
    const qty = Number(body.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 3) {
      return Response.json(
        { error: { code: "invalid_qty", message: "qty harus bilangan bulat 1–3." } },
        { status: 400 }
      );
    }
    payload.qty = qty;
  }

  if (body.max_price !== undefined && body.max_price !== null && body.max_price !== "") {
    const maxPrice = Number(body.max_price);
    if (!Number.isFinite(maxPrice) || maxPrice <= 0) {
      return Response.json(
        { error: { code: "invalid_max_price", message: "max_price harus berupa angka KR positif." } },
        { status: 400 }
      );
    }
    payload.max_price = maxPrice;
  }

  const ip = getClientIp(request);
  const result = await fetchKopsuShop("POST", "/shop/accounts", {
    body: payload,
    idempotencyKey,
    visitorIp: ip,
    timeoutMs: 30000,
  });

  await logAdminAudit({
    adminId: session.adminId,
    action: "kopsu_take_account",
    targetType: "kopsu_account",
    targetId: merchant,
    meta: {
      idempotencyKey,
      status: result.status,
      jobId: (result.data as { id?: string } | null)?.id ?? null,
    },
    ipAddress: ip,
  });

  return Response.json(result.data, {
    status: result.status,
    headers: result.retryAfter ? { "Retry-After": result.retryAfter } : {},
  });
}
