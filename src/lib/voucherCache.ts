import { prisma } from "@/lib/prisma";
import { fetchKopsuShop } from "@/lib/kopsuServer";
import { getVoucherCacheSettings } from "@/lib/settingsServer";
import {
  parseConservativeVoucherName,
  type VoucherDiscountRule,
} from "@/lib/pricing";
import type {
  KopsuAccount,
  KopsuAccountVoucher,
  KopsuAccountVouchersResponse,
  KopsuAccountsListResponse,
} from "@/types/store";

export interface MerchantVoucherCacheRecord extends VoucherDiscountRule {
  merchantId: string;
  accountId: string | null;
  voucherId: string | null;
  voucherName: string | null;
  fetchedAt: Date;
  expiresAt: Date;
  lastError: string | null;
  updatedAt: Date;
}

const VALID_MERCHANTS = ["kopken", "tomoro", "janjiw", "fore", "chagee", "mixue"] as const;
const ERROR_BACKOFF_MS = 2 * 60 * 1000;
const NO_ACCOUNT_BACKOFF_MS = 15 * 60 * 1000;

const pendingRefreshes = new Map<string, Promise<MerchantVoucherCacheRecord>>();

function toRecord(row: {
  merchantId: string;
  accountId: string | null;
  voucherId: string | null;
  voucherName: string | null;
  usable: boolean;
  discountType: string | null;
  discountValue: number | null;
  maxDiscountIdr: number | null;
  minOrderIdr: number | null;
  validUntil: Date | null;
  source: string;
  useVoucherPricing: boolean;
  adminDiscountType: string | null;
  adminDiscountValue: number | null;
  adminMaxDiscountIdr: number | null;
  adminMinOrderIdr: number | null;
  fetchedAt: Date;
  expiresAt: Date;
  lastError: string | null;
  updatedAt: Date;
}): MerchantVoucherCacheRecord {
  return {
    merchantId: row.merchantId,
    accountId: row.accountId,
    voucherId: row.voucherId,
    voucherName: row.voucherName,
    usable: row.usable,
    discountType: row.discountType,
    discountValue: row.discountValue,
    maxDiscountIdr: row.maxDiscountIdr,
    minOrderIdr: row.minOrderIdr,
    validUntil: row.validUntil,
    source: row.source,
    useVoucherPricing: row.useVoucherPricing,
    adminDiscountType: row.adminDiscountType,
    adminDiscountValue: row.adminDiscountValue,
    adminMaxDiscountIdr: row.adminMaxDiscountIdr,
    adminMinOrderIdr: row.adminMinOrderIdr,
    fetchedAt: row.fetchedAt,
    expiresAt: row.expiresAt,
    lastError: row.lastError,
    updatedAt: row.updatedAt,
  };
}

function buildFallbackRecord(merchantId: string, now = new Date()): MerchantVoucherCacheRecord {
  return {
    merchantId,
    accountId: null,
    voucherId: null,
    voucherName: null,
    usable: false,
    discountType: null,
    discountValue: null,
    maxDiscountIdr: null,
    minOrderIdr: null,
    validUntil: null,
    source: "none",
    useVoucherPricing: true,
    adminDiscountType: null,
    adminDiscountValue: null,
    adminMaxDiscountIdr: null,
    adminMinOrderIdr: null,
    fetchedAt: now,
    expiresAt: now,
    lastError: null,
    updatedAt: now,
  };
}

function hasValidAdminOverride(
  existing: {
    adminDiscountType?: string | null;
    adminDiscountValue?: number | null;
  } | null
): boolean {
  return Boolean(
    existing &&
      (existing.adminDiscountType === "fixed" || existing.adminDiscountType === "percent") &&
      typeof existing.adminDiscountValue === "number" &&
      existing.adminDiscountValue > 0
  );
}

function extractKopsuError(data: unknown, fallback: string): string {
  if (data && typeof data === "object" && "error" in data) {
    const err = (data as { error?: { code?: string; message?: string } }).error;
    if (err?.code) return `${err.code}${err.message ? `: ${err.message}` : ""}`.slice(0, 255);
  }
  return fallback.slice(0, 255);
}

async function saveCacheResult(
  merchantId: string,
  data: {
    accountId: string | null;
    voucherId: string | null;
    voucherName: string | null;
    usable: boolean;
    discountType: string | null;
    discountValue: number | null;
    maxDiscountIdr: number | null;
    minOrderIdr: number | null;
    validUntil: Date | null;
    source: string;
    fetchedAt: Date;
    expiresAt: Date;
    lastError: string | null;
  }
): Promise<MerchantVoucherCacheRecord> {
  const row = await prisma.merchantVoucherCache.upsert({
    where: { merchantId },
    update: data,
    create: {
      merchantId,
      ...data,
    },
  });
  return toRecord(row);
}

async function refreshMerchantVoucherCache(
  merchantId: string,
  visitorIp?: string
): Promise<MerchantVoucherCacheRecord> {
  const now = new Date();
  const { ttlHours } = await getVoucherCacheSettings();
  const ttlMs = ttlHours * 60 * 60 * 1000;
  const normalExpiry = new Date(now.getTime() + ttlMs);

  let existing = null;
  try {
    existing = await prisma.merchantVoucherCache.findUnique({ where: { merchantId } });
  } catch {
    return buildFallbackRecord(merchantId, now);
  }

  const adminOverrideActive = hasValidAdminOverride(existing);

  // Fore does not use Kopsu accounts.
  if (merchantId === "fore") {
    try {
      return await saveCacheResult(merchantId, {
        accountId: null,
        voucherId: null,
        voucherName: null,
        usable: adminOverrideActive,
        discountType: null,
        discountValue: null,
        maxDiscountIdr: null,
        minOrderIdr: null,
        validUntil: null,
        source: adminOverrideActive ? "admin_override" : "none",
        fetchedAt: now,
        expiresAt: normalExpiry,
        lastError: null,
      });
    } catch {
      return existing ? toRecord(existing) : buildFallbackRecord(merchantId, now);
    }
  }

  // 1. Fetch accounts for merchant
  const accRes = await fetchKopsuShop(
    "GET",
    `/shop/accounts?merchant=${encodeURIComponent(merchantId)}&limit=10`,
    { visitorIp, timeoutMs: 15000 }
  );

  if (accRes.status < 200 || accRes.status >= 300) {
    const errMsg = extractKopsuError(accRes.data, `http_${accRes.status}`);
    try {
      return await saveCacheResult(merchantId, {
        accountId: existing?.accountId ?? null,
        voucherId: null,
        voucherName: null,
        usable: false,
        discountType: null,
        discountValue: null,
        maxDiscountIdr: null,
        minOrderIdr: null,
        validUntil: null,
        source: "none",
        fetchedAt: now,
        expiresAt: new Date(now.getTime() + ERROR_BACKOFF_MS),
        lastError: errMsg,
      });
    } catch {
      return buildFallbackRecord(merchantId, now);
    }
  }

  const accounts = ((accRes.data as KopsuAccountsListResponse | null)?.accounts ?? []) as KopsuAccount[];
  const candidate = accounts.find(
    (acc) =>
      !acc.busy && (acc.vouchers_available === null || acc.vouchers_available === undefined || acc.vouchers_available > 0)
  );

  if (!candidate) {
    try {
      return await saveCacheResult(merchantId, {
        accountId: null,
        voucherId: null,
        voucherName: null,
        usable: false,
        discountType: null,
        discountValue: null,
        maxDiscountIdr: null,
        minOrderIdr: null,
        validUntil: null,
        source: "none",
        fetchedAt: now,
        expiresAt: new Date(now.getTime() + Math.min(ttlMs, NO_ACCOUNT_BACKOFF_MS)),
        lastError: "no_account",
      });
    } catch {
      return buildFallbackRecord(merchantId, now);
    }
  }

  // 2. Fetch vouchers for the selected account
  const vchRes = await fetchKopsuShop(
    "GET",
    `/shop/accounts/${encodeURIComponent(candidate.id)}/vouchers`,
    { visitorIp, timeoutMs: 15000 }
  );

  if (vchRes.status < 200 || vchRes.status >= 300) {
    const errMsg = extractKopsuError(vchRes.data, `http_${vchRes.status}`);
    try {
      return await saveCacheResult(merchantId, {
        accountId: candidate.id,
        voucherId: null,
        voucherName: null,
        usable: false,
        discountType: null,
        discountValue: null,
        maxDiscountIdr: null,
        minOrderIdr: null,
        validUntil: null,
        source: "none",
        fetchedAt: now,
        expiresAt: new Date(now.getTime() + ERROR_BACKOFF_MS),
        lastError: errMsg,
      });
    } catch {
      return buildFallbackRecord(merchantId, now);
    }
  }

  const vouchers = ((vchRes.data as KopsuAccountVouchersResponse | null)?.vouchers ?? []) as KopsuAccountVoucher[];
  const usableVoucher = vouchers.find((v) => {
    if (!v.usable) return false;
    if (v.valid_until) {
      const exp = new Date(v.valid_until).getTime();
      if (Number.isFinite(exp) && exp <= now.getTime()) return false;
    }
    return true;
  });

  if (!usableVoucher) {
    try {
      return await saveCacheResult(merchantId, {
        accountId: candidate.id,
        voucherId: null,
        voucherName: null,
        usable: false,
        discountType: null,
        discountValue: null,
        maxDiscountIdr: null,
        minOrderIdr: null,
        validUntil: null,
        source: "none",
        fetchedAt: now,
        expiresAt: normalExpiry,
        lastError: "no_usable_voucher",
      });
    } catch {
      return buildFallbackRecord(merchantId, now);
    }
  }

  const parsed = parseConservativeVoucherName(usableVoucher.name);
  const validUntilDate = usableVoucher.valid_until ? new Date(usableVoucher.valid_until) : null;
  const safeValidUntil =
    validUntilDate && Number.isFinite(validUntilDate.getTime()) ? validUntilDate : null;

  const effectiveExpiresAt =
    safeValidUntil && safeValidUntil.getTime() < normalExpiry.getTime()
      ? safeValidUntil
      : normalExpiry;

  const source = adminOverrideActive
    ? "admin_override"
    : parsed
      ? "auto_parsed"
      : "none";

  try {
    return await saveCacheResult(merchantId, {
      accountId: candidate.id,
      voucherId: usableVoucher.id ?? null,
      voucherName: usableVoucher.name.slice(0, 191),
      usable: true,
      discountType: parsed?.discountType ?? null,
      discountValue: parsed?.discountValue ?? null,
      maxDiscountIdr: parsed?.maxDiscountIdr ?? null,
      minOrderIdr: parsed?.minOrderIdr ?? null,
      validUntil: safeValidUntil,
      source,
      fetchedAt: now,
      expiresAt: effectiveExpiresAt,
      lastError: null,
    });
  } catch {
    return buildFallbackRecord(merchantId, now);
  }
}

export async function getOrRefreshMerchantVoucherCache(
  merchantId: string,
  options?: { force?: boolean; visitorIp?: string }
): Promise<MerchantVoucherCacheRecord> {
  const safeMerchant = merchantId.trim().toLowerCase();
  if (!safeMerchant) return buildFallbackRecord(merchantId);

  if (!options?.force) {
    try {
      const hit = await prisma.merchantVoucherCache.findUnique({
        where: { merchantId: safeMerchant },
      });
      if (hit && hit.expiresAt.getTime() > Date.now()) {
        return toRecord(hit);
      }
    } catch {
      return buildFallbackRecord(safeMerchant);
    }
  }

  const pending = pendingRefreshes.get(safeMerchant);
  if (pending) return pending;

  const task = refreshMerchantVoucherCache(safeMerchant, options?.visitorIp).finally(() => {
    pendingRefreshes.delete(safeMerchant);
  });
  pendingRefreshes.set(safeMerchant, task);
  return task;
}

export async function invalidateMerchantVoucherCache(
  merchantId: string,
  reason?: string
): Promise<void> {
  const safeMerchant = merchantId.trim().toLowerCase();
  if (!safeMerchant) return;

  try {
    await prisma.merchantVoucherCache.upsert({
      where: { merchantId: safeMerchant },
      update: {
        expiresAt: new Date(0),
        usable: false,
        voucherId: null,
        lastError: reason ? reason.slice(0, 255) : "invalidated",
      },
      create: {
        merchantId: safeMerchant,
        usable: false,
        source: "none",
        expiresAt: new Date(0),
        lastError: reason ? reason.slice(0, 255) : "invalidated",
      },
    });
  } catch {
    // Ignore cache invalidation DB failure
  }
}

export async function getAllMerchantVoucherCaches(): Promise<MerchantVoucherCacheRecord[]> {
  const rows = await prisma.merchantVoucherCache.findMany({
    orderBy: { merchantId: "asc" },
  });
  const byMerchant = new Map(rows.map((r) => [r.merchantId, toRecord(r)]));
  return VALID_MERCHANTS.map((m) => byMerchant.get(m) ?? buildFallbackRecord(m, new Date(0)));
}
