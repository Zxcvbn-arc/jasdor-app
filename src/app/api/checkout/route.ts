import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { fetchKopsuMenuCached, fetchKopsuShop, getClientIp } from "@/lib/kopsuServer";
import {
  calculateKopsuUnitPrice,
  getKopsuErrorMessage,
  getPayWithOptions,
  sanitizeKopsuCustomerName,
} from "@/lib/kopsu";
import { calculateSellPriceBigInt, estimateDiscountedCostIdr } from "@/lib/pricing";
import { getPricingSettings } from "@/lib/settingsServer";
import {
  getOrRefreshMerchantVoucherCache,
  invalidateMerchantVoucherCache,
} from "@/lib/voucherCache";
import { createMidtransSnapTransaction } from "@/lib/midtrans";
import {
  dispatchPendingNotifications,
  enqueueOrderNotifications,
} from "@/lib/notifications/dispatcher";
import type { KopsuOutletResponse, KopsuProductDetail, MenuItem, OptionGroup } from "@/types/store";

const CHECKOUT_KEY_PATTERN = /^[a-zA-Z0-9._:-]{8,64}$/;
const MERCHANT_PATTERN = /^[a-z0-9_-]{2,32}$/;
const OUTLET_PATTERN = /^[a-zA-Z0-9_.-]{1,64}$/;
const PRODUCT_PATTERN = /^[0-9]{1,16}$/;
const PAYMENT_EXPIRY_MINUTES = 30;

interface CheckoutItemInput {
  productId: string;
  qty: number;
  options: Record<string, string>;
  note?: string;
}

function normalizeWhatsapp(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  return digits;
}

function generateOrderCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(6);
  let out = "JD-";
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function toMenuItem(raw: KopsuProductDetail): MenuItem {
  const optionGroups: OptionGroup[] = (raw.options ?? []).map((opt) => ({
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
    id: raw.id,
    brandId: raw.merchant,
    category: "",
    name: raw.name,
    description: raw.description ?? null,
    price: raw.price,
    officialPrice: raw.price,
    image: raw.image,
    soldOut: raw.sold_out,
    hasOptions: raw.has_options,
    source: "api",
    optionGroups,
    variants: raw.variants ?? [],
  };
}

function extractQuoteTotal(quoteData: unknown): bigint | null {
  if (!quoteData || typeof quoteData !== "object") return null;
  const obj = quoteData as Record<string, unknown>;
  for (const key of ["total", "total_price", "amount", "payable"]) {
    const val = obj[key];
    if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
      return BigInt(Math.round(val));
    }
  }
  return null;
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: { code: "invalid_json", message: "Body bukan JSON yang valid." } },
      { status: 400 }
    );
  }

  // Strictly ignore any price fields sent by the client.
  const checkoutKey = typeof body.checkoutKey === "string" ? body.checkoutKey.trim() : "";
  const customerName = typeof body.customerName === "string" ? body.customerName.trim().slice(0, 120) : "";
  const rawWa = typeof body.customerWhatsapp === "string" ? body.customerWhatsapp.trim() : "";
  const customerWhatsapp = normalizeWhatsapp(rawWa);
  const merchantId = typeof body.merchantId === "string" ? body.merchantId.trim() : "";
  const outletId = typeof body.outletId === "string" ? body.outletId.trim() : "";
  const outletAck = body.outletAck === true;
  const rawItems = Array.isArray(body.items) ? body.items : [];

  if (!CHECKOUT_KEY_PATTERN.test(checkoutKey)) {
    return Response.json(
      { error: { code: "invalid_checkout_key", message: "checkoutKey tidak valid." } },
      { status: 400 }
    );
  }
  if (!customerName || customerName.length < 2) {
    return Response.json(
      { error: { code: "invalid_name", message: "Nama pemesan wajib diisi." } },
      { status: 400 }
    );
  }
  if (!/^62[0-9]{8,14}$/.test(customerWhatsapp)) {
    return Response.json(
      { error: { code: "invalid_whatsapp", message: "Nomor WhatsApp tidak valid." } },
      { status: 400 }
    );
  }
  if (!MERCHANT_PATTERN.test(merchantId) || !OUTLET_PATTERN.test(outletId)) {
    return Response.json(
      { error: { code: "invalid_outlet", message: "Merchant atau outlet tidak valid." } },
      { status: 400 }
    );
  }
  if (rawItems.length < 1 || rawItems.length > 10) {
    return Response.json(
      { error: { code: "invalid_items", message: "Keranjang harus berisi 1–10 baris menu." } },
      { status: 400 }
    );
  }

  const parsedItems: CheckoutItemInput[] = [];
  let totalQty = 0;
  for (const raw of rawItems) {
    if (!raw || typeof raw !== "object") {
      return Response.json(
        { error: { code: "invalid_items", message: "Format item tidak valid." } },
        { status: 400 }
      );
    }
    const r = raw as Record<string, unknown>;
    const itemMerchantId = typeof r.merchantId === "string" ? r.merchantId.trim() : "";
    const itemOutletId = typeof r.outletId === "string" ? r.outletId.trim() : "";
    if (
      !itemMerchantId ||
      !itemOutletId ||
      itemMerchantId !== merchantId ||
      itemOutletId !== outletId
    ) {
      return Response.json(
        {
          error: {
            code: "mixed_outlet_cart",
            message: "Satu pesanan hanya boleh berisi menu dari satu merchant dan satu outlet.",
          },
        },
        { status: 400 }
      );
    }
    const productId = typeof r.productId === "string" ? r.productId.trim() : "";
    const qty = typeof r.qty === "number" && Number.isInteger(r.qty) ? r.qty : 0;
    const note = typeof r.note === "string" ? r.note.trim().slice(0, 255) : undefined;
    if (!PRODUCT_PATTERN.test(productId) || qty < 1 || qty > 20) {
      return Response.json(
        { error: { code: "invalid_items", message: "ID produk atau jumlah tidak valid." } },
        { status: 400 }
      );
    }
    const options: Record<string, string> = {};
    if (r.options && typeof r.options === "object") {
      for (const [k, v] of Object.entries(r.options as Record<string, unknown>)) {
        if (typeof v === "string" && v.trim()) {
          options[k] = v.trim();
        } else if (Array.isArray(v) && typeof v[0] === "string" && v[0].trim()) {
          options[k] = v.map(String).join(",");
        }
      }
    }
    totalQty += qty;
    parsedItems.push({ productId, qty, options, ...(note ? { note } : {}) });
  }
  if (totalQty > 20) {
    return Response.json(
      { error: { code: "invalid_items", message: "Total item maksimal 20 per pesanan." } },
      { status: 400 }
    );
  }

  // Idempotent retry: return existing order for the same checkoutKey
  const existing = await prisma.order.findUnique({
    where: { checkoutKey },
    include: { payment: true },
  });
  if (existing) {
    return Response.json({
      code: existing.code,
      accessToken: existing.accessToken,
      status: existing.status,
      totalSellIdr: Number(existing.totalSellIdr),
      expiresAt: existing.expiresAt.toISOString(),
      snapToken: existing.payment?.snapToken ?? null,
      snapRedirectUrl: existing.payment?.snapRedirectUrl ?? null,
    });
  }

  const ip = getClientIp(request);

  // Verify outlet availability from Kopsu
  const outletRes = await fetchKopsuMenuCached(`/menu/${merchantId}/outlets`, ip);
  if (outletRes.status < 200 || outletRes.status >= 300) {
    return Response.json(
      { error: { code: "kopsu_unavailable", message: "Layanan outlet sedang tidak tersedia. Checkout dinonaktifkan sementara." } },
      { status: 503 }
    );
  }
  const outlets = ((outletRes.data as { outlets?: KopsuOutletResponse[] })?.outlets ?? []);
  const matchedOutlet = outlets.find((o) => o.id === outletId);
  if (matchedOutlet && !matchedOutlet.open) {
    return Response.json(
      { error: { code: "store_closed", message: "Outlet sedang tutup saat ini." } },
      { status: 409 }
    );
  }
  const outletName =
    matchedOutlet?.name ||
    (typeof body.outletName === "string" && body.outletName.trim()
      ? body.outletName.trim().slice(0, 191)
      : outletId);

  const [{ markupPercent }, voucherCache] = await Promise.all([
    getPricingSettings(),
    getOrRefreshMerchantVoucherCache(merchantId, { visitorIp: ip }),
  ]);

  // Compute authoritative unit cost & sell price from raw Kopsu product detail
  const computedItems: Array<{
    productId: string;
    productName: string;
    options: Record<string, string>;
    note?: string;
    qty: number;
    unitCostIdr: bigint;
    unitSellIdr: bigint;
  }> = [];
  let totalCostIdr = BigInt(0);
  let totalSellIdr = BigInt(0);

  for (const item of parsedItems) {
    const detailRes = await fetchKopsuMenuCached(
      `/menu/${merchantId}/outlets/${outletId}/products/${item.productId}`,
      ip
    );
    if (detailRes.status < 200 || detailRes.status >= 300) {
      return Response.json(
        { error: { code: "kopsu_unavailable", message: "Menu tidak dapat diverifikasi saat ini. Coba lagi sebentar." } },
        { status: 503 }
      );
    }
    const detail = detailRes.data as KopsuProductDetail;
    if (detail.merchant !== merchantId || detail.outlet_id !== outletId) {
      return Response.json(
        { error: { code: "mixed_outlet_cart", message: "Detail menu tidak cocok dengan merchant atau outlet yang dipilih." } },
        { status: 409 }
      );
    }
    if (detail.sold_out) {
      return Response.json(
        { error: { code: "sold_out", message: `Menu ${detail.name} sedang habis di outlet ini.` } },
        { status: 409 }
      );
    }

    const menuItem = toMenuItem(detail);
    const selectedMap: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(item.options)) {
      selectedMap[k] = v.split(",").filter(Boolean);
    }
    const unitCost = BigInt(calculateKopsuUnitPrice(menuItem, selectedMap));
    const unitSell = calculateSellPriceBigInt(unitCost, markupPercent);
    const qtyBig = BigInt(item.qty);

    totalCostIdr += unitCost * qtyBig;
    totalSellIdr += unitSell * qtyBig;

    computedItems.push({
      productId: item.productId,
      productName: (detail.name || item.productId).slice(0, 191),
      options: item.options,
      ...(item.note ? { note: item.note } : {}),
      qty: item.qty,
      unitCostIdr: unitCost,
      unitSellIdr: unitSell,
    });
  }

  const kopsuName = sanitizeKopsuCustomerName(customerName, merchantId);
  const kopsuItems = computedItems.map((c) => ({
    product_id: c.productId,
    quantity: c.qty,
    options: c.options,
    ...(c.note ? { note: c.note } : {}),
  }));
  const defaultPayWith = getPayWithOptions(merchantId)[0] ?? "qris";

  // Build Kopsu payload (stored server-side, reused identically at dispatch time)
  const kopsuPayload: Record<string, unknown> = {
    merchant: merchantId,
    outlet_id: outletId,
    name: kopsuName,
    items: kopsuItems,
    pay_with: defaultPayWith,
    allow_full_price: false,
    ...(merchantId !== "fore" && voucherCache.usable && voucherCache.accountId
      ? { account_id: voucherCache.accountId }
      : {}),
    ...(voucherCache.usable && voucherCache.voucherId
      ? { voucher: voucherCache.voucherId }
      : { voucher: "auto" }),
    ...(outletAck ? { outlet_ack: true } : {}),
  };

  const effectiveCostIdr = estimateDiscountedCostIdr(totalCostIdr, voucherCache);
  const finalTotalSellIdr =
    effectiveCostIdr < totalCostIdr
      ? calculateSellPriceBigInt(effectiveCostIdr, markupPercent)
      : totalSellIdr;

  // Verify total cost against live Kopsu quote before accepting payment
  const quoteRes = await fetchKopsuShop("POST", "/shop/quote", {
    body: {
      merchant: merchantId,
      outlet_id: outletId,
      name: kopsuName,
      items: kopsuItems,
      pay_with: defaultPayWith,
      allow_full_price: false,
      fresh: true,
      ...(merchantId !== "fore" && voucherCache.usable && voucherCache.accountId
        ? { account_id: voucherCache.accountId }
        : {}),
      ...(voucherCache.usable && voucherCache.voucherId
        ? { voucher: voucherCache.voucherId }
        : { voucher: "auto" }),
    },
    visitorIp: ip,
    timeoutMs: 30000,
  });

  if (quoteRes.status < 200 || quoteRes.status >= 300) {
    const errObj = (quoteRes.data as { error?: { code?: string; message?: string } })?.error;
    const errCode = errObj?.code || "kopsu_unavailable";
    if (
      ["no_voucher", "voucher_rejected", "invalid_voucher", "no_account", "account_banned"].includes(
        errCode
      )
    ) {
      await invalidateMerchantVoucherCache(merchantId, errCode);
      return Response.json(
        {
          error: {
            code: "voucher_invalidated",
            message:
              "Promo atau voucher outlet berubah atau sedang tidak tersedia. Muat ulang harga menu terbaru.",
          },
        },
        { status: 409 }
      );
    }

    const detail = getKopsuErrorMessage(errCode, errObj?.message);
    return Response.json(
      {
        error: {
          code: errCode,
          message: `Tidak dapat memverifikasi harga live ke Kopsu (${errCode}: ${detail}). Checkout dinonaktifkan sementara.`,
        },
      },
      { status: quoteRes.status === 409 ? 409 : 503 }
    );
  }

  const quoteObj = (
    quoteRes.data && typeof quoteRes.data === "object" ? quoteRes.data : null
  ) as Record<string, unknown> | null;

  if (quoteObj?.voucher_applies === false) {
    await invalidateMerchantVoucherCache(merchantId, "voucher_not_applicable");
    return Response.json(
      {
        error: {
          code: "voucher_invalidated",
          message:
            "Voucher outlet tidak berlaku untuk pesanan ini. Muat ulang harga menu untuk mendapatkan harga terbaru.",
        },
      },
      { status: 409 }
    );
  }

  if (typeof quoteObj?.account_id === "string" && quoteObj.account_id.trim()) {
    kopsuPayload.account_id = quoteObj.account_id.trim();
  }

  const quoteTotal = extractQuoteTotal(quoteRes.data);
  if (quoteTotal !== null && quoteTotal !== effectiveCostIdr) {
    await invalidateMerchantVoucherCache(merchantId, "cost_mismatch");
    return Response.json(
      {
        error: {
          code: "cost_mismatch",
          message:
            "Harga outlet berubah dan berbeda dari kalkulasi menu. Silakan muat ulang harga menu.",
        },
      },
      { status: 409 }
    );
  }

  const authoritativeCostIdr = quoteTotal ?? effectiveCostIdr;

  const now = new Date();
  const expiresAt = new Date(now.getTime() + PAYMENT_EXPIRY_MINUTES * 60 * 1000);
  const code = generateOrderCode();
  const accessToken = randomBytes(24).toString("hex"); // 48 chars CSPRNG
  const midtransOrderId = `${code}-${Date.now().toString(36).toUpperCase()}`;

  // Save customer, order, items, payment, and initial status history in ONE transaction
  const created = await prisma.$transaction(async (tx) => {
    const customer = await tx.customer.upsert({
      where: { whatsapp: customerWhatsapp },
      update: { name: customerName },
      create: { name: customerName, whatsapp: customerWhatsapp },
    });

    const order = await tx.order.create({
      data: {
        code,
        accessToken,
        checkoutKey,
        customerId: customer.id,
        merchantId,
        outletId,
        outletName,
        status: "MENUNGGU_PEMBAYARAN",
        markupPercent,
        totalCostIdr: authoritativeCostIdr,
        totalSellIdr: finalTotalSellIdr,
        kopsuPayloadJson: kopsuPayload as never,
        outletAck,
        expiresAt,
        items: {
          create: computedItems.map((i) => ({
            productId: i.productId,
            productName: i.productName,
            optionsJson: i.options as never,
            note: i.note ?? null,
            qty: i.qty,
            unitCostIdr: i.unitCostIdr,
            unitSellIdr: i.unitSellIdr,
          })),
        },
        payment: {
          create: {
            provider: "midtrans",
            midtransOrderId,
            amountIdr: finalTotalSellIdr,
            status: "pending",
            expiresAt,
          },
        },
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: "MENUNGGU_PEMBAYARAN",
            actorType: "customer",
            note: "Order dibuat dan menunggu pembayaran Midtrans.",
          },
        },
      },
      include: { payment: true },
    });

    await enqueueOrderNotifications(tx, {
      orderId: order.id,
      toStatus: "MENUNGGU_PEMBAYARAN",
    });

    return order;
  });

  // Create Midtrans Snap transaction OUTSIDE DB transaction
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL?.trim();
  const finishUrl = baseUrl
    ? `${baseUrl.replace(/\/$/, "")}/pesanan?token=${encodeURIComponent(created.accessToken)}`
    : undefined;

  try {
    const rawItemsSellSum = computedItems.reduce(
      (sum, i) => sum + Number(i.unitSellIdr) * i.qty,
      0
    );
    const snapDiff = Number(created.totalSellIdr) - rawItemsSellSum;
    const snapItems =
      snapDiff === 0
        ? computedItems.map((i) => ({
            id: i.productId,
            name: i.productName,
            price: Number(i.unitSellIdr),
            quantity: i.qty,
          }))
        : snapDiff < 0
          ? [
              ...computedItems.map((i) => ({
                id: i.productId,
                name: i.productName,
                price: Number(i.unitSellIdr),
                quantity: i.qty,
              })),
              {
                id: "PROMO-DISC",
                name: "Diskon Promo Outlet",
                price: snapDiff,
                quantity: 1,
              },
            ]
          : [
              {
                id: created.code,
                name: `Pesanan ${outletName}`,
                price: Number(created.totalSellIdr),
                quantity: 1,
              },
            ];

    const snap = await createMidtransSnapTransaction({
      orderId: midtransOrderId,
      grossAmountIdr: created.totalSellIdr,
      customerName,
      customerPhone: customerWhatsapp,
      items: snapItems,
      startTime: now,
      expiryMinutes: PAYMENT_EXPIRY_MINUTES,
      finishUrl,
    });

    await prisma.payment.update({
      where: { orderId: created.id },
      data: {
        snapToken: snap.token,
        snapRedirectUrl: snap.redirectUrl,
      },
    });

    await dispatchPendingNotifications({ orderId: created.id });

    return Response.json({
      code: created.code,
      accessToken: created.accessToken,
      status: created.status,
      totalSellIdr: Number(created.totalSellIdr),
      expiresAt: created.expiresAt.toISOString(),
      snapToken: snap.token,
      snapRedirectUrl: snap.redirectUrl,
    });
  } catch (err) {
    return Response.json(
      {
        error: {
          code: "payment_gateway_error",
          message: err instanceof Error ? err.message : "Gagal membuka pembayaran Midtrans.",
        },
        code: created.code,
        accessToken: created.accessToken,
      },
      { status: 502 }
    );
  }
}
