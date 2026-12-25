import { createHash, timingSafeEqual } from "node:crypto";

export interface MidtransConfig {
  env: "sandbox" | "production";
  serverKey: string;
  clientKey: string;
  signatureSecretKey: string;
  snapBaseUrl: string;
  apiBaseUrl: string;
}

export function getMidtransConfig(): MidtransConfig {
  const env = process.env.MIDTRANS_ENV === "production" ? "production" : "sandbox";
  const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim() || "";
  const clientKey = process.env.MIDTRANS_CLIENT_KEY?.trim() || "";
  const signatureSecretKey = process.env.MIDTRANS_SIGNATURE_SECRET_KEY?.trim() || "";

  if (!serverKey || !signatureSecretKey) {
    throw new Error("Kredensial Midtrans (MIDTRANS_SERVER_KEY / MIDTRANS_SIGNATURE_SECRET_KEY) belum diatur.");
  }

  return {
    env,
    serverKey,
    clientKey,
    signatureSecretKey,
    snapBaseUrl:
      env === "production"
        ? "https://app.midtrans.com"
        : "https://app.sandbox.midtrans.com",
    apiBaseUrl:
      env === "production"
        ? "https://api.midtrans.com"
        : "https://api.sandbox.midtrans.com",
  };
}

/**
 * Formats a UTC Date as Midtrans WIB timestamp: "YYYY-MM-DD HH:MM:SS +0700"
 */
export function formatMidtransStartTime(date: Date): string {
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${wib.getUTCFullYear()}-${pad(wib.getUTCMonth() + 1)}-${pad(wib.getUTCDate())} ${pad(
    wib.getUTCHours()
  )}:${pad(wib.getUTCMinutes())}:${pad(wib.getUTCSeconds())} +0700`;
}

/**
 * Strictly parses Midtrans `gross_amount` (e.g. "24000.00", "24000", 24000) to BigInt Rupiah.
 * Rejects invalid formats or non-zero fractional cents.
 */
export function parseMidtransGrossAmount(raw: unknown): bigint {
  const str =
    typeof raw === "string"
      ? raw.trim()
      : typeof raw === "number" && Number.isFinite(raw)
        ? String(raw)
        : "";
  const match = /^([0-9]+)(?:\.([0-9]+))?$/.exec(str);
  if (!match) {
    throw new Error("Format gross_amount tidak valid.");
  }
  const frac = match[2] ?? "";
  if (frac && !/^0+$/.test(frac)) {
    throw new Error("gross_amount memiliki nilai desimal di luar Rupiah penuh.");
  }
  return BigInt(match[1]);
}

/**
 * Verifies Midtrans webhook signature using Signature Secret Key (since 28 Oct 2026)
 * with timing-safe comparison.
 */
export function verifyMidtransSignature(
  payload: {
    order_id?: unknown;
    status_code?: unknown;
    gross_amount?: unknown;
    signature_key?: unknown;
  },
  signatureSecretKey: string
): boolean {
  if (!signatureSecretKey) return false;
  const orderId = typeof payload.order_id === "string" ? payload.order_id : "";
  const statusCode = typeof payload.status_code === "string" ? payload.status_code : "";
  const grossAmount = typeof payload.gross_amount === "string" ? payload.gross_amount : "";
  const signatureKey =
    typeof payload.signature_key === "string" ? payload.signature_key.toLowerCase() : "";

  if (!orderId || !statusCode || !grossAmount || !signatureKey) return false;

  const expected = createHash("sha512")
    .update(orderId + statusCode + grossAmount + signatureSecretKey)
    .digest("hex");

  const bufExpected = Buffer.from(expected, "utf8");
  const bufActual = Buffer.from(signatureKey, "utf8");
  if (bufExpected.length !== bufActual.length) return false;
  return timingSafeEqual(bufExpected, bufActual);
}

export type MidtransAction = "paid" | "pending" | "expired" | "refunded" | "ignore";

export function mapMidtransStatusToAction(
  transactionStatus: string,
  fraudStatus?: string | null
): MidtransAction {
  const status = transactionStatus.toLowerCase();
  const fraud = (fraudStatus ?? "").toLowerCase();

  if (status === "settlement") return "paid";
  if (status === "capture") {
    return fraud === "accept" ? "paid" : "pending";
  }
  if (status === "pending") return "pending";
  if (status === "deny" || status === "cancel" || status === "expire" || status === "failure") {
    return "expired";
  }
  if (status === "refund" || status === "partial_refund") {
    return "refunded";
  }
  return "ignore";
}

function basicAuthHeader(serverKey: string): string {
  return `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`;
}

export async function createMidtransSnapTransaction(params: {
  orderId: string;
  grossAmountIdr: bigint;
  customerName: string;
  customerPhone: string;
  items: Array<{ id: string; name: string; price: number; quantity: number }>;
  startTime: Date;
  expiryMinutes: number;
  finishUrl?: string;
}): Promise<{ token: string; redirectUrl: string }> {
  const cfg = getMidtransConfig();
  const body: Record<string, unknown> = {
    transaction_details: {
      order_id: params.orderId,
      gross_amount: Number(params.grossAmountIdr),
    },
    item_details: params.items.map((item) => ({
      id: item.id.slice(0, 50),
      price: item.price,
      quantity: item.quantity,
      name: item.name.slice(0, 50),
    })),
    customer_details: {
      first_name: params.customerName.slice(0, 50),
      phone: params.customerPhone.slice(0, 20),
    },
    expiry: {
      start_time: formatMidtransStartTime(params.startTime),
      unit: "minute",
      duration: params.expiryMinutes,
    },
  };
  if (params.finishUrl) {
    body.callbacks = { finish: params.finishUrl };
  }

  const res = await fetch(`${cfg.snapBaseUrl}/snap/v1/transactions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: basicAuthHeader(cfg.serverKey),
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });

  const data = (await res.json().catch(() => null)) as {
    token?: string;
    redirect_url?: string;
    error_messages?: string[];
  } | null;

  if (!res.ok || !data?.token || !data?.redirect_url) {
    const detail = data?.error_messages?.join(", ") || `HTTP ${res.status}`;
    throw new Error(`Gagal membuat transaksi Midtrans: ${detail}`);
  }

  return { token: data.token, redirectUrl: data.redirect_url };
}

export interface MidtransRefundEntry {
  refund_chargeback_id?: number | string;
  refund_amount?: string;
  reason?: string;
  refund_key?: string;
  created_at?: string;
  bank_confirmed_at?: string;
  refund_method?: string;
  [key: string]: unknown;
}

export interface MidtransStatusResponse {
  order_id: string;
  transaction_id?: string;
  transaction_status: string;
  fraud_status?: string;
  status_code: string;
  status_message?: string;
  gross_amount: string;
  payment_type?: string;
  acquirer?: string;
  settlement_time?: string;
  refund_amount?: string;
  refunds?: MidtransRefundEntry[];
  [key: string]: unknown;
}

export type MidtransRefundOutcome =
  | "accepted"
  | "rejected"
  | "duplicate"
  | "invalid_state"
  | "invalid_amount"
  | "unknown"
  | "failed";

export interface MidtransRefundResult {
  ok: boolean;
  outcome: MidtransRefundOutcome;
  httpStatus: number;
  statusCode: string;
  statusMessage: string;
  transactionStatus?: string;
  refundChargebackId?: string | null;
  refundKey?: string | null;
  bankConfirmedAt?: string | null;
  raw?: Record<string, unknown> | null;
}

/**
 * Computes a deterministic webhook deduplication hash that differentiates
 * refund notifications before and after `bank_confirmed_at` is populated.
 */
export function computeMidtransEventHash(status: MidtransStatusResponse): string {
  const normalizedRefunds = Array.isArray(status.refunds)
    ? status.refunds
        .map((r) => ({
          refund_key: r.refund_key ?? "",
          refund_chargeback_id: r.refund_chargeback_id != null ? String(r.refund_chargeback_id) : "",
          refund_amount: r.refund_amount ?? "",
          bank_confirmed_at: r.bank_confirmed_at ?? "",
        }))
        .sort((a, b) =>
          `${a.refund_key}|${a.refund_chargeback_id}|${a.bank_confirmed_at}`.localeCompare(
            `${b.refund_key}|${b.refund_chargeback_id}|${b.bank_confirmed_at}`
          )
        )
    : [];

  return createHash("sha256")
    .update(
      JSON.stringify({
        order_id: status.order_id,
        transaction_id: status.transaction_id ?? "",
        transaction_status: status.transaction_status,
        fraud_status: status.fraud_status ?? "",
        gross_amount: status.gross_amount,
        status_code: status.status_code,
        refund_amount: status.refund_amount ?? "",
        refunds: normalizedRefunds,
      })
    )
    .digest("hex");
}

/**
 * Parses Midtrans timestamp strings ("YYYY-MM-DD HH:MM:SS") interpreted as WIB (+07:00)
 * or ISO-8601 strings into a UTC Date.
 */
export function parseMidtransTimestamp(raw: unknown): Date | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed.replace(" ", "T")}+07:00`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Classifies Midtrans refund response based on body `status_code` (not just HTTP status).
 */
export function classifyMidtransRefundStatusCode(
  bodyStatusCode: string,
  httpStatus: number
): MidtransRefundOutcome {
  if (httpStatus === 0 || httpStatus >= 500) return "unknown";
  if (bodyStatusCode === "200") return "accepted";
  if (bodyStatusCode === "202") return "rejected";
  if (bodyStatusCode === "406") return "duplicate";
  if (bodyStatusCode === "412") return "invalid_state";
  if (bodyStatusCode === "414") return "invalid_amount";
  if (!bodyStatusCode && httpStatus >= 200 && httpStatus < 300) return "accepted";
  return "failed";
}

export async function requestMidtransRefund(params: {
  transactionOrOrderId: string;
  channel: "MIDTRANS_DIRECT" | "MIDTRANS_STANDARD";
  refundKey: string;
  amountIdr: bigint;
  reason: string;
}): Promise<MidtransRefundResult> {
  const cfg = getMidtransConfig();
  const path =
    params.channel === "MIDTRANS_DIRECT"
      ? `/v2/${encodeURIComponent(params.transactionOrOrderId)}/refund/online/direct`
      : `/v2/${encodeURIComponent(params.transactionOrOrderId)}/refund`;

  let res: Response;
  try {
    res = await fetch(`${cfg.apiBaseUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: basicAuthHeader(cfg.serverKey),
      },
      body: JSON.stringify({
        refund_key: params.refundKey,
        amount: Number(params.amountIdr),
        reason: params.reason.slice(0, 200),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
  } catch (err) {
    return {
      ok: false,
      outcome: "unknown",
      httpStatus: 0,
      statusCode: "0",
      statusMessage: err instanceof Error ? err.message.slice(0, 255) : "Koneksi/timeout ke Midtrans.",
    };
  }

  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  const bodyStatusCode =
    typeof data?.status_code === "string"
      ? data.status_code.trim()
      : typeof data?.status_code === "number"
        ? String(data.status_code)
        : "";
  const statusMessage =
    typeof data?.status_message === "string"
      ? data.status_message.slice(0, 255)
      : `HTTP ${res.status}`;
  const outcome = classifyMidtransRefundStatusCode(bodyStatusCode, res.status);
  const transactionStatus =
    typeof data?.transaction_status === "string" ? data.transaction_status : undefined;
  const refundChargebackId =
    data?.refund_chargeback_id != null ? String(data.refund_chargeback_id) : null;
  const refundKey = typeof data?.refund_key === "string" ? data.refund_key : null;
  const bankConfirmedAt =
    typeof data?.bank_confirmed_at === "string" ? data.bank_confirmed_at : null;

  return {
    ok: outcome === "accepted",
    outcome,
    httpStatus: res.status,
    statusCode: bodyStatusCode || String(res.status),
    statusMessage,
    transactionStatus,
    refundChargebackId,
    refundKey,
    bankConfirmedAt,
    raw: data,
  };
}

export async function getMidtransTransactionStatus(
  midtransOrderId: string
): Promise<MidtransStatusResponse> {
  const cfg = getMidtransConfig();
  const res = await fetch(
    `${cfg.apiBaseUrl}/v2/${encodeURIComponent(midtransOrderId)}/status`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: basicAuthHeader(cfg.serverKey),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    }
  );

  const data = (await res.json().catch(() => null)) as MidtransStatusResponse | null;
  if (!res.ok || !data || !data.order_id || !data.transaction_status) {
    throw new Error(`Gagal mengecek status Midtrans (${midtransOrderId}): HTTP ${res.status}`);
  }
  return data;
}
