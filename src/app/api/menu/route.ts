import {
  checkMenuVisitorRateLimit,
  fetchKopsuMenuCached,
  getClientIp,
} from "@/lib/kopsuServer";
import { getPricingSettings } from "@/lib/settingsServer";
import {
  applyMarkupWithVoucherToMenuList,
  applyMarkupWithVoucherToProductDetail,
} from "@/lib/pricing";
import { getOrRefreshMerchantVoucherCache } from "@/lib/voucherCache";

const ALLOWED_ROUTE =
  /^\/menu(?:\/[a-z0-9_-]+\/outlets(?:\/[a-zA-Z0-9_.-]{1,40}(?:\/products\/[0-9]{1,16})?)?)?$/;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const raw = url.searchParams.get("path") ?? "";
  const [name, query = ""] = raw.split("?");

  const secFetchSite = request.headers.get("sec-fetch-site");
  let isAllowedOrigin = false;
  if (secFetchSite) {
    isAllowedOrigin = secFetchSite === "same-origin";
  } else {
    // Fallback for older browsers that omit Sec-Fetch-Site
    const referer = request.headers.get("referer");
    if (referer) {
      try {
        isAllowedOrigin = new URL(referer).origin === url.origin;
      } catch {
        isAllowedOrigin = false;
      }
    }
  }

  if (
    !isAllowedOrigin ||
    !ALLOWED_ROUTE.test(name) ||
    name.includes("..") ||
    name.endsWith("/.") ||
    raw.length > 300
  ) {
    return Response.json(
      { error: { code: "forbidden", message: "Akses ditolak." } },
      { status: 403 }
    );
  }

  const params = new URLSearchParams();
  if (name.endsWith("/outlets")) {
    const input = new URLSearchParams(query);
    const q = input.get("q")?.trim().toLowerCase().slice(0, 40);
    if (q) params.set("q", q);
    for (const k of ["lat", "lng"] as const) {
      const v = input.get(k);
      if (v && Number.isFinite(Number(v))) {
        params.set(k, String(Number(v)));
      }
    }
    params.sort();
  }

  const path = name + (params.size ? `?${params.toString()}` : "");
  const ip = getClientIp(request);

  const merchantMatch = /^\/menu\/([a-z0-9_-]+)\/outlets/.exec(name);
  const merchantId = merchantMatch?.[1] ?? "";
  if (name.endsWith("/outlets") && merchantId) {
    // Non-blocking warm-up so voucher cache is ready when user opens an outlet menu.
    void getOrRefreshMerchantVoucherCache(merchantId, { visitorIp: ip }).catch(() => {});
  }

  const rate = checkMenuVisitorRateLimit(ip);
  if (!rate.allowed) {
    return Response.json(
      {
        error: {
          code: "visitor_limited",
          message: "Terlalu banyak permintaan dari perangkatmu. Tunggu sebentar.",
        },
      },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const result = await fetchKopsuMenuCached(path, ip);
  let payload = result.data;

  // Never expose raw Kopsu cost prices to customer-facing menu/product endpoints.
  if (result.status >= 200 && result.status < 300) {
    const isProductDetail = /\/products\/[0-9]{1,16}$/.test(name);
    const isOutletMenu = /\/outlets\/[a-zA-Z0-9_.-]{1,40}$/.test(name);
    if (isProductDetail || isOutletMenu) {
      const [{ markupPercent }, voucherCache] = await Promise.all([
        getPricingSettings(),
        merchantId
          ? getOrRefreshMerchantVoucherCache(merchantId, { visitorIp: ip })
          : Promise.resolve(null),
      ]);
      payload = isProductDetail
        ? applyMarkupWithVoucherToProductDetail(result.data, markupPercent, voucherCache)
        : applyMarkupWithVoucherToMenuList(result.data, markupPercent, voucherCache);
    }
  }

  return Response.json(payload, {
    status: result.status,
    headers: result.retryAfter ? { "Retry-After": result.retryAfter } : {},
  });
}
