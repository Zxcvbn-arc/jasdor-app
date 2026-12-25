import {
  KopsuApiError,
  KopsuMenuGroup,
  KopsuOrderResponse,
  KopsuOutletResponse,
  KopsuProductDetail,
  MenuItem,
  OptionGroup,
  Outlet,
} from "@/types/store";
import { getKopsuErrorMessage } from "@/lib/kopsu";
import { resolveMenuImage } from "@/lib/menuImageResolver";

export class KopsuClientError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function parseResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data?.error ?? {}) as Partial<KopsuApiError>;
    const code = err.code ?? "internal_error";
    const message = getKopsuErrorMessage(code, err.message);
    throw new KopsuClientError(code, message, res.status);
  }
  return data as T;
}

export async function fetchOutlets(
  merchant: string,
  params?: { q?: string; lat?: number; lng?: number },
  signal?: AbortSignal
): Promise<Outlet[]> {
  const qs = new URLSearchParams();
  if (params?.q?.trim()) qs.set("q", params.q.trim());
  if (typeof params?.lat === "number" && typeof params?.lng === "number") {
    qs.set("lat", String(params.lat));
    qs.set("lng", String(params.lng));
  }
  const apiPath = `/menu/${merchant}/outlets${qs.size ? `?${qs.toString()}` : ""}`;
  const res = await fetch(`/api/menu?path=${encodeURIComponent(apiPath)}`, {
    cache: "no-store",
    signal,
  });
  const data = await parseResponse<{ merchant: string; outlets: KopsuOutletResponse[] }>(res);
  return (data.outlets ?? []).map((o) => ({
    id: o.id,
    brandId: merchant,
    name: o.name,
    address: o.address,
    isOpen: o.open,
    hours: o.hours,
    lat: o.lat,
    lng: o.lng,
    distanceKm: o.distance_km ?? undefined,
    image: o.image,
    source: "api",
  }));
}

export async function fetchOutletMenu(
  merchant: string,
  outletId: string,
  signal?: AbortSignal
): Promise<MenuItem[]> {
  const apiPath = `/menu/${merchant}/outlets/${outletId}`;
  const res = await fetch(`/api/menu?path=${encodeURIComponent(apiPath)}`, {
    cache: "no-store",
    signal,
  });
  const data = await parseResponse<{
    merchant: string;
    outlet_id: string;
    groups: KopsuMenuGroup[];
  }>(res);

  const items: MenuItem[] = [];
  const seen = new Set<string>();

  for (const group of data.groups ?? []) {
    for (const p of group.products ?? []) {
      const key = `${group.name}::${p.id}`;
      if (seen.has(key)) continue;
      seen.add(key);

      items.push({
        id: p.id,
        brandId: merchant,
        category: group.name,
        name: p.name,
        description: p.description ?? null,
        price: p.price,
        officialPrice: p.price,
        image: resolveMenuImage(merchant, p.name, p.image),
        soldOut: p.sold_out,
        hasOptions: p.has_options,
        source: "api",
        optionGroups: [],
      });
    }
  }

  return items;
}

export async function fetchProductDetail(
  merchant: string,
  outletId: string,
  productId: string,
  baseItem: MenuItem,
  signal?: AbortSignal
): Promise<MenuItem> {
  const apiPath = `/menu/${merchant}/outlets/${outletId}/products/${productId}`;
  const res = await fetch(`/api/menu?path=${encodeURIComponent(apiPath)}`, {
    cache: "no-store",
    signal,
  });
  const data = await parseResponse<KopsuProductDetail>(res);

  const optionGroups: OptionGroup[] = (data.options ?? []).map((opt) => ({
    id: opt.key,
    title: opt.name,
    type: "radio",
    required: true,
    defaultChoiceId: opt.default,
    onlyFor: opt.only_for,
    choices: (opt.choices ?? []).map((c) => ({
      id: c.value,
      label: c.label,
      priceDelta: c.extra_price ?? 0,
      soldOut: c.sold_out,
    })),
  }));

  return {
    ...baseItem,
    name: data.name ?? baseItem.name,
    description: data.description ?? baseItem.description,
    price: data.price ?? baseItem.price,
    image: resolveMenuImage(merchant, data.name ?? baseItem.name, data.image ?? baseItem.image),
    soldOut: data.sold_out ?? baseItem.soldOut,
    hasOptions: data.has_options ?? baseItem.hasOptions,
    optionGroups,
    variants: data.variants ?? [],
  };
}

export async function quoteKopsuOrder(payload: Record<string, unknown>) {
  const res = await fetch("/api/shop/quote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  return parseResponse<Record<string, unknown>>(res);
}

export async function createKopsuOrder(
  idempotencyKey: string,
  payload: Record<string, unknown>
): Promise<KopsuOrderResponse> {
  const res = await fetch("/api/shop/orders", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  return parseResponse<KopsuOrderResponse>(res);
}

export async function getKopsuOrderStatus(orderId: string): Promise<KopsuOrderResponse> {
  const res = await fetch(`/api/shop/orders/${encodeURIComponent(orderId)}`, {
    cache: "no-store",
  });
  return parseResponse<KopsuOrderResponse>(res);
}

export async function getKopsuOrderReceipt(orderId: string): Promise<Record<string, unknown>> {
  const res = await fetch(`/api/shop/orders/${encodeURIComponent(orderId)}/receipt`, {
    cache: "no-store",
  });
  return parseResponse<Record<string, unknown>>(res);
}

export async function cancelKopsuOrder(orderId: string): Promise<KopsuOrderResponse> {
  const res = await fetch(`/api/shop/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: "POST",
    cache: "no-store",
  });
  return parseResponse<KopsuOrderResponse>(res);
}
