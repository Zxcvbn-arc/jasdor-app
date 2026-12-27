export interface VoucherDiscountRule {
  usable: boolean;
  useVoucherPricing?: boolean;
  validUntil?: Date | string | null;
  discountType?: string | null;
  discountValue?: number | null;
  maxDiscountIdr?: number | null;
  minOrderIdr?: number | null;
  adminDiscountType?: string | null;
  adminDiscountValue?: number | null;
  adminMaxDiscountIdr?: number | null;
  adminMinOrderIdr?: number | null;
  source?: string | null;
}

export interface ParsedVoucherDiscount {
  discountType: "percent" | "fixed";
  discountValue: number;
  maxDiscountIdr: number | null;
  minOrderIdr: number | null;
}

const ZERO = BigInt(0);
const C99 = BigInt(99);
const C100 = BigInt(100);
const C499 = BigInt(499);
const C500 = BigInt(500);
const C9999 = BigInt(9999);
const C10000 = BigInt(10000);

function parseIdrToken(rawNumber?: string, unit?: string): number | null {
  if (!rawNumber) return null;
  const normalized = rawNumber.replace(/[.,]/g, "");
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return null;
  const mult = unit ? 1000 : 1;
  const val = Math.trunc(num * mult);
  return val > 0 ? val : null;
}

export function parseConservativeVoucherName(name: string): ParsedVoucherDiscount | null {
  const cleaned = name.replace(/\s+/g, " ").trim();
  if (!cleaned) return null;

  if (/(?:hingga|up\s*to|beli\s*1|b1g1|buy\s*1|gratis|free|cashback|poin|point)/i.test(cleaned)) {
    return null;
  }

  let minOrderIdr: number | null = null;
  const minMatch = /(?:min(?:imal)?\.?\s*(?:belanja|order|transaksi)?\s*(?:rp\.?\s*([0-9][0-9.,]*)|([0-9]+)\s*(rb|ribu|k)))/i.exec(
    cleaned
  );
  if (minMatch) {
    minOrderIdr = minMatch[1]
      ? parseIdrToken(minMatch[1])
      : parseIdrToken(minMatch[2], minMatch[3]);
  }

  const pctMatch = /(?:diskon|potongan|hemat)\s*([0-9]{1,2})\s*%/i.exec(cleaned);
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    if (!Number.isInteger(pct) || pct <= 0 || pct > 90) return null;

    let maxDiscountIdr: number | null = null;
    const maxMatch = /(?:maks(?:imal)?\.?|max\.?|s\/d)\s*(?:rp\.?\s*([0-9][0-9.,]*)|([0-9]+)\s*(rb|ribu|k))/i.exec(
      cleaned
    );
    if (maxMatch) {
      maxDiscountIdr = maxMatch[1]
        ? parseIdrToken(maxMatch[1])
        : parseIdrToken(maxMatch[2], maxMatch[3]);
    }

    return {
      discountType: "percent",
      discountValue: pct,
      maxDiscountIdr,
      minOrderIdr,
    };
  }

  const fixedMatch = /(?:diskon|potongan|hemat)\s*(?:rp\.?\s*([0-9][0-9.,]*)|([0-9]+)\s*(rb|ribu|k))\b/i.exec(
    cleaned
  );
  if (fixedMatch) {
    const amount = fixedMatch[1]
      ? parseIdrToken(fixedMatch[1])
      : parseIdrToken(fixedMatch[2], fixedMatch[3]);
    if (!amount || amount <= 0) return null;
    return {
      discountType: "fixed",
      discountValue: amount,
      maxDiscountIdr: null,
      minOrderIdr,
    };
  }

  return null;
}

export function estimateDiscountedCostIdr(
  rawCostIdr: bigint,
  cache: VoucherDiscountRule | null,
  now: Date = new Date()
): bigint {
  if (rawCostIdr <= ZERO || !cache) return rawCostIdr;
  if (cache.useVoucherPricing === false) return rawCostIdr;
  if (!cache.usable) return rawCostIdr;

  if (cache.validUntil) {
    const validUntilMs =
      cache.validUntil instanceof Date
        ? cache.validUntil.getTime()
        : new Date(cache.validUntil).getTime();
    if (Number.isFinite(validUntilMs) && validUntilMs <= now.getTime()) {
      return rawCostIdr;
    }
  }

  const hasAdminOverride =
    (cache.adminDiscountType === "fixed" || cache.adminDiscountType === "percent") &&
    typeof cache.adminDiscountValue === "number" &&
    Number.isInteger(cache.adminDiscountValue) &&
    cache.adminDiscountValue > 0;

  const discountType = hasAdminOverride ? cache.adminDiscountType : cache.discountType;
  const discountValue = hasAdminOverride ? cache.adminDiscountValue : cache.discountValue;
  const maxDiscountIdr = hasAdminOverride ? cache.adminMaxDiscountIdr : cache.maxDiscountIdr;
  const minOrderIdr = hasAdminOverride ? cache.adminMinOrderIdr : cache.minOrderIdr;

  if (
    (discountType !== "fixed" && discountType !== "percent") ||
    typeof discountValue !== "number" ||
    !Number.isInteger(discountValue) ||
    discountValue <= 0
  ) {
    return rawCostIdr;
  }

  if (typeof minOrderIdr === "number" && Number.isInteger(minOrderIdr) && minOrderIdr > 0) {
    if (rawCostIdr < BigInt(minOrderIdr)) {
      return rawCostIdr;
    }
  }

  let discount = ZERO;
  if (discountType === "fixed") {
    discount = BigInt(discountValue);
  } else {
    const safePct = Math.max(0, Math.min(100, discountValue));
    discount = (rawCostIdr * BigInt(safePct)) / C100;
    if (
      typeof maxDiscountIdr === "number" &&
      Number.isInteger(maxDiscountIdr) &&
      maxDiscountIdr > 0
    ) {
      const cap = BigInt(maxDiscountIdr);
      if (discount > cap) discount = cap;
    }
  }

  const effective = rawCostIdr - discount;
  return effective > ZERO ? effective : ZERO;
}

export const MIN_MARKUP_PERCENT = 0;
export const MAX_MARKUP_PERCENT = 500;
export const DEFAULT_MARKUP_PERCENT = 15;
export const DEFAULT_QRIS_FEE_BPS = 5; // 0.05% = 5 basis points

export function validateMarkupPercent(value: unknown): number {
  const num = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof num !== "number" || !Number.isInteger(num)) {
    throw new Error("Persentase markup harus berupa bilangan bulat.");
  }
  if (num < MIN_MARKUP_PERCENT || num > MAX_MARKUP_PERCENT) {
    throw new Error(`Persentase markup harus antara ${MIN_MARKUP_PERCENT}% hingga ${MAX_MARKUP_PERCENT}%.`);
  }
  return num;
}

export function ceilTo500BigInt(amount: bigint): bigint {
  if (amount <= ZERO) return ZERO;
  return ((amount + C499) / C500) * C500;
}

/**
 * Calculates unit selling price in Rupiah using integer math only:
 * ceil_to_500(costIdr * (100 + markupPercent) / 100)
 */
export function calculateSellPriceBigInt(costIdr: bigint, markupPercent: number): bigint {
  validateMarkupPercent(markupPercent);
  if (costIdr <= ZERO) return ZERO;
  const raw = (costIdr * BigInt(100 + markupPercent) + C99) / C100;
  return ceilTo500BigInt(raw);
}

export function calculateSellPriceIdr(costIdr: number, markupPercent: number): number {
  if (!Number.isInteger(costIdr) || costIdr < 0) {
    throw new Error("Harga modal harus berupa bilangan bulat non-negatif.");
  }
  return Number(calculateSellPriceBigInt(BigInt(costIdr), markupPercent));
}

export function calculateGatewayFeeEstimateBigInt(grossSellIdr: bigint, feeBps: number): bigint {
  if (grossSellIdr <= ZERO || feeBps <= 0) return ZERO;
  return (grossSellIdr * BigInt(feeBps) + C9999) / C10000;
}

export function doesMarkupCoverGatewayFee(
  markupPercent: number,
  feeBps: number
): { covered: boolean; warning: string | null } {
  const safeFeeBps = Math.max(0, Math.min(9999, Math.trunc(feeBps)));
  // Break-even: markup * (1 - fee) >= fee  <=>  markupBps * (10000 - feeBps) >= feeBps * 10000
  const markupBps = BigInt(markupPercent) * C100;
  const covered = markupBps * BigInt(10000 - safeFeeBps) >= BigInt(safeFeeBps) * C10000;
  if (covered) return { covered: true, warning: null };
  const feePct = (safeFeeBps / 100).toFixed(2);
  return {
    covered: false,
    warning: `Markup ${markupPercent}% belum menutup estimasi biaya gateway ${feePct}%.`,
  };
}

function asPositiveInt(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.trunc(value)
    : 0;
}

/**
 * Strips raw Kopsu cost prices from outlet menu response and replaces with selling prices.
 */
export function applyMarkupToMenuList(raw: unknown, markupPercent: number): unknown {
  return applyMarkupWithVoucherToMenuList(raw, markupPercent, null);
}

export function applyMarkupWithVoucherToMenuList(
  raw: unknown,
  markupPercent: number,
  voucherCache: VoucherDiscountRule | null
): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const data = raw as {
    merchant?: unknown;
    outlet_id?: unknown;
    groups?: Array<{
      name?: unknown;
      products?: Array<{
        id?: unknown;
        name?: unknown;
        description?: unknown;
        price?: unknown;
        image?: unknown;
        sold_out?: unknown;
        has_options?: unknown;
      }>;
    }>;
  };

  if (!Array.isArray(data.groups)) return raw;

  return {
    merchant: data.merchant,
    outlet_id: data.outlet_id,
    groups: data.groups.map((group) => ({
      name: group.name,
      products: Array.isArray(group.products)
        ? group.products.map((p) => ({
            id: p.id,
            name: p.name,
            description: p.description ?? null,
            price: Number(
              calculateSellPriceBigInt(
                estimateDiscountedCostIdr(BigInt(asPositiveInt(p.price)), voucherCache),
                markupPercent
              )
            ),
            image: p.image ?? null,
            sold_out: Boolean(p.sold_out),
            has_options: Boolean(p.has_options),
          }))
        : [],
    })),
  };
}

/**
 * Strips raw Kopsu cost prices from product detail response and replaces with selling prices.
 * Authoritative order pricing is ALWAYS recomputed server-side from raw Kopsu cost at checkout.
 */
export function applyMarkupToProductDetail(raw: unknown, markupPercent: number): unknown {
  return applyMarkupWithVoucherToProductDetail(raw, markupPercent, null);
}

export function applyMarkupWithVoucherToProductDetail(
  raw: unknown,
  markupPercent: number,
  voucherCache: VoucherDiscountRule | null
): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const data = raw as {
    merchant?: unknown;
    outlet_id?: unknown;
    id?: unknown;
    name?: unknown;
    description?: unknown;
    price?: unknown;
    image?: unknown;
    sold_out?: unknown;
    has_options?: unknown;
    options?: Array<{
      key?: string;
      name?: unknown;
      default?: unknown;
      only_for?: unknown;
      choices?: Array<{
        value?: unknown;
        label?: unknown;
        extra_price?: unknown;
        sold_out?: unknown;
      }>;
    }>;
    variants?: Array<{
      options?: Record<string, string>;
      price?: unknown;
    }>;
  };

  const baseCost = asPositiveInt(data.price);
  const baseEffective = estimateDiscountedCostIdr(BigInt(baseCost), voucherCache);
  const baseSell = Number(calculateSellPriceBigInt(baseEffective, markupPercent));

  const variantOptionKeys = new Set<string>();
  const variants = Array.isArray(data.variants)
    ? data.variants.map((v) => {
        if (v.options && typeof v.options === "object") {
          for (const k of Object.keys(v.options)) {
            variantOptionKeys.add(k);
          }
        }
        const variantEffective = estimateDiscountedCostIdr(
          BigInt(asPositiveInt(v.price)),
          voucherCache
        );
        return {
          options: v.options ?? {},
          price: Number(calculateSellPriceBigInt(variantEffective, markupPercent)),
        };
      })
    : [];

  const options = Array.isArray(data.options)
    ? data.options.map((opt) => {
        const isVariantKey = typeof opt.key === "string" && variantOptionKeys.has(opt.key);
        return {
          key: opt.key,
          name: opt.name,
          ...(opt.default !== undefined ? { default: opt.default } : {}),
          ...(opt.only_for !== undefined ? { only_for: opt.only_for } : {}),
          choices: Array.isArray(opt.choices)
            ? opt.choices.map((c) => {
                const rawExtra = asPositiveInt(c.extra_price);
                const extraCombinedSell = Number(
                  calculateSellPriceBigInt(
                    estimateDiscountedCostIdr(BigInt(baseCost + rawExtra), voucherCache),
                    markupPercent
                  )
                );
                const sellExtra =
                  rawExtra === 0
                    ? 0
                    : isVariantKey
                      ? Math.max(0, extraCombinedSell - baseSell)
                      : voucherCache
                        ? Math.max(0, extraCombinedSell - baseSell)
                        : calculateSellPriceIdr(rawExtra, markupPercent);
                return {
                  value: c.value,
                  label: c.label,
                  extra_price: sellExtra,
                  ...(c.sold_out !== undefined ? { sold_out: Boolean(c.sold_out) } : {}),
                };
              })
            : [],
        };
      })
    : [];

  return {
    merchant: data.merchant,
    outlet_id: data.outlet_id,
    id: data.id,
    name: data.name,
    description: data.description ?? null,
    price: baseSell,
    image: data.image ?? null,
    sold_out: Boolean(data.sold_out),
    has_options: Boolean(data.has_options),
    options,
    variants,
  };
}
