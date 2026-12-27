import type { KopsuOrderStatus, MenuItem, OptionGroup, PayWithMethod } from "@/types/store";

export const KOPSU_BASE_URL = "https://kopsu.app/api/v1";

export const PAY_WITH_BY_MERCHANT: Record<string, PayWithMethod[]> = {
  kopken: ["qris", "dana", "ovo", "blu"],
  tomoro: ["shopeepay", "gopay", "dana", "linkaja", "ovo"],
  janjiw: ["shopeepay", "gopay"],
  fore: ["qris"],
  chagee: ["qris"],
  mixue: ["qris"],
};

export const PAY_WITH_LABELS: Record<PayWithMethod, string> = {
  qris: "QRIS",
  dana: "DANA",
  ovo: "OVO",
  blu: "blu by BCA Digital",
  shopeepay: "ShopeePay",
  gopay: "GoPay",
  linkaja: "LinkAja",
};

export const ORDER_STATUS_META: Record<
  KopsuOrderStatus,
  { label: string; badgeClass: string; pollMs: number | null }
> = {
  processing: {
    label: "Sedang diproses",
    badgeClass: "bg-[#fff1d6] text-[#8a5a00]",
    pollMs: 4000,
  },
  awaiting_payment: {
    label: "Menunggu pembayaran",
    badgeClass: "bg-[#e0eeff] text-[#175cd3]",
    pollMs: 6000,
  },
  paid: {
    label: "Sudah dibayar · Sedang dibuat",
    badgeClass: "bg-[#d6f5e9] text-[#065844]",
    pollMs: 10000,
  },
  completed: {
    label: "Selesai",
    badgeClass: "bg-[#d6f5e9] text-[#065844]",
    pollMs: null,
  },
  cancelled: {
    label: "Dibatalkan",
    badgeClass: "bg-red-100 text-[#b42318]",
    pollMs: null,
  },
  failed: {
    label: "Gagal dibuat",
    badgeClass: "bg-red-100 text-[#b42318]",
    pollMs: null,
  },
};

export const KOPSU_ERROR_MESSAGES: Record<string, string> = {
  missing_key: "API key belum diatur di server (MENU_API_KEY).",
  invalid_key: "API key tidak valid atau sudah diganti.",
  key_revoked: "API key sudah dicabut.",
  account_disabled: "Akses akun Store sedang dinonaktifkan.",
  scope_denied: "Izin order belum aktif pada API key ini.",
  subscription_required: "Langganan API order belum aktif.",
  order_quota_empty: "Slot order periode ini sudah habis.",
  checkout_quota_empty: "Kuota checkout Kopi Kenangan hari ini sudah habis.",
  rate_limited: "Terlalu banyak permintaan. Coba tunggu sebentar.",
  quota_exhausted: "Kuota request menu hari ini sudah habis.",
  daily_cap: "Batas harian request menu pada API key ini sudah tercapai.",
  spend_cap: "Batas belanja KR harian pada API key ini sudah tercapai.",
  visitor_limited: "Terlalu banyak permintaan dari perangkatmu. Tunggu sebentar.",
  invalid_json: "Isi permintaan bukan JSON yang valid.",
  invalid_payment_account: "Nomor HP OVO atau blu kosong atau salah format.",
  body_too_large: "Isi permintaan melebihi batas 64 KB.",
  method_not_allowed: "Metode HTTP tidak diizinkan untuk endpoint ini.",
  too_many_orders: "Sudah ada 3 order yang sedang diproses. Tunggu salah satu selesai.",
  merchant_not_found: "Merchant tidak ditemukan.",
  merchant_locked: "Akses merchant belum dibuka untuk akun Store ini.",
  outlet_not_found: "Outlet tidak ditemukan. Coba cari ulang outlet.",
  product_not_found: "Menu tidak tersedia di outlet ini.",
  temporarily_unavailable: "Data sementara tidak tersedia. Coba lagi sebentar.",
  idempotency_required: "Header Idempotency-Key wajib dikirim.",
  invalid_idempotency_key: "Format Idempotency-Key tidak valid (1-64 karakter: huruf, angka, . _ : -).",
  no_account_needed: "Fore Coffee tidak membutuhkan akun untuk membuat order.",
  invalid_qty: "Jumlah akun di luar batas (1-3, atau merchant hanya mendukung 1).",
  invalid_name: "Nama tidak valid (gunakan huruf biasa 2-20 karakter).",
  invalid_max_price: "Batas harga max_price harus berupa angka KR yang valid.",
  out_of_stock: "Stok akun merchant sedang kosong.",
  price_changed: "Harga akun naik melewati batas max_price, KR tidak terpotong.",
  take_running: "Pembelian akun sebelumnya masih berjalan. Tunggu hingga selesai.",
  insufficient_credits: "Saldo KR tidak mencukupi. Top up di Store terlebih dahulu.",
  daily_share_full: "Jatah ambil akun hari ini sudah habis. Coba lagi besok.",
  take_failed: "Gagal mengambil akun, KR tidak terpotong.",
  job_not_found: "Nomor pembelian akun tidak ditemukan.",
  account_not_found: "Akun tidak ditemukan atau sudah tidak tersedia.",
  invalid_items: "Isi keranjang tidak valid (1-10 baris, maksimal 20 item).",
  invalid_option: "Pilihan opsi menu tidak ditemukan.",
  option_unavailable: "Kombinasi pilihan opsi sedang tidak tersedia.",
  note_unsupported: "Merchant ini tidak mendukung catatan per item.",
  no_account: "Tidak ada akun merchant yang siap dipakai saat ini.",
  wrong_merchant: "Akun yang dipilih bukan milik merchant tersebut.",
  invalid_voucher: "Voucher tidak valid untuk akun atau merchant ini.",
  voucher_rejected: "Voucher tidak dapat digunakan untuk pesanan ini.",
  invalid_pay_with: "Metode pembayaran tidak tersedia untuk merchant ini.",
  invalid_packaging: "Nilai packaging harus berupa boolean.",
  packaging_unsupported: "Merchant ini tidak menyediakan kantong belanja.",
  invalid_pickup_time: "Format jam ambil tidak valid (HH:MM) atau sudah lewat.",
  pickup_time_unsupported: "Merchant ini hanya mendukung ambil sekarang.",
  invalid_points: "Poin harus berupa bilangan bulat.",
  points_unsupported: "Merchant ini tidak mendukung pembayaran dengan poin.",
  no_voucher: "Tidak ada voucher yang dapat digunakan.",
  sold_out: "Menu sedang habis di outlet ini.",
  item_unavailable: "Item tidak dapat dipesan di outlet ini.",
  store_closed: "Outlet sedang tutup.",
  schedule_rejected: "Jam ambil tidak tersedia di outlet ini.",
  payment_unavailable: "Metode pembayaran tidak ditawarkan untuk order ini.",
  packaging_unavailable: "Outlet tidak menyediakan kantong belanja.",
  points_insufficient: "Saldo poin akun tidak mencukupi.",
  account_busy: "Akun sedang dipakai order lain. Tunggu atau pilih akun lain.",
  account_banned: "Akun diblokir. Gunakan akun lain.",
  order_failed: "Order gagal dibuat di Kopsu, slot order dikembalikan.",
  outlet_warning: "Outlet ini sering menolak pesanan. Konfirmasi untuk melanjutkan.",
  in_doubt: "Status belum pasti. Jangan ulangi otomatis, cek di Store terlebih dahulu.",
  order_not_found: "Order Kopsu tidak ditemukan.",
  receipt_unavailable: "Struk belum tersedia (menunggu pembayaran atau sudah lewat 24 jam).",
  not_cancellable: "Pesanan ini sudah tidak dapat dibatalkan.",
  cancel_failed: "Pembatalan belum berhasil. Cek status lalu coba lagi.",
  menu_api_off: "API menu sedang dimatikan sementara.",
  restarting: "Server sedang dimuat ulang. Coba lagi dalam 10 detik.",
  internal_error: "Terjadi kesalahan internal pada server Kopsu.",
};

export function sanitizeKopsuCustomerName(rawName: string, merchantId: string): string {
  if (merchantId === "kopken") {
    const cleaned = rawName.replace(/\s+/g, " ").trim().slice(0, 24);
    return cleaned.length >= 2 ? cleaned : "Pelanggan";
  }
  // Other merchants require letters and spaces only, 2-20 chars.
  const lettersOnly = rawName
    .replace(/[^a-zA-Z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 20)
    .trim();
  return lettersOnly.length >= 2 ? lettersOnly : "Pelanggan";
}

export function getKopsuErrorMessage(code?: string, fallback?: string): string {
  if (code && KOPSU_ERROR_MESSAGES[code]) return KOPSU_ERROR_MESSAGES[code];
  return fallback || "Terjadi kesalahan saat menghubungi server Kopsu.";
}

export function getPayWithOptions(brandId: string): PayWithMethod[] {
  return PAY_WITH_BY_MERCHANT[brandId] ?? ["qris"];
}

export function needsPaymentPhone(payWith: PayWithMethod): boolean {
  return payWith === "ovo" || payWith === "blu";
}

/**
 * Evaluates Kopsu `options[].only_for` condition against currently selected options.
 */
export function isOptionGroupVisible(
  group: OptionGroup,
  selectedOptions: Record<string, string[]>
): boolean {
  if (!group.onlyFor) return true;
  return Object.entries(group.onlyFor).every(([depKey, expected]) => {
    const selected = selectedOptions[depKey] ?? [];
    if (Array.isArray(expected)) {
      return expected.some((val) => selected.includes(val));
    }
    return selected.includes(expected);
  });
}

/**
 * Calculates unit price following Kopsu API v1 rules (section 3.3):
 * - If `variants` matches selected options: use `variant.price` + `extra_price`
 *   for selected option keys NOT listed in that variant's `options`.
 * - Otherwise: use `item.price` + sum of `extra_price` for all visible selected options.
 */
export function calculateKopsuUnitPrice(
  item: Pick<MenuItem, "price" | "optionGroups" | "variants">,
  selectedOptions: Record<string, string[]>
): number {
  const visibleGroups = item.optionGroups.filter((g) =>
    isOptionGroupVisible(g, selectedOptions)
  );

  const matchedVariant = item.variants?.find((variant) =>
    Object.entries(variant.options).every(
      ([k, v]) => (selectedOptions[k] ?? [])[0] === v
    )
  );

  const variantKeys = new Set(matchedVariant ? Object.keys(matchedVariant.options) : []);
  let total = matchedVariant ? matchedVariant.price : item.price;

  for (const group of visibleGroups) {
    if (variantKeys.has(group.id)) continue;
    const chosen = selectedOptions[group.id] ?? [];
    for (const choiceId of chosen) {
      const found = group.choices.find((c) => c.id === choiceId);
      if (found) total += found.priceDelta;
    }
  }

  return total;
}

export function buildKopsuOptionsPayload(
  optionGroups: OptionGroup[],
  selectedOptions: Record<string, string[]>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const group of optionGroups) {
    if (!isOptionGroupVisible(group, selectedOptions)) continue;
    const chosen = selectedOptions[group.id] ?? [];
    if (chosen.length > 0) {
      out[group.id] = chosen.join(",");
    }
  }
  return out;
}
