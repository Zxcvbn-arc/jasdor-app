export type RefundChannelValue = "MIDTRANS_DIRECT" | "MIDTRANS_STANDARD" | "MANUAL";

export const PAID_KOPSU_STATUSES = ["DIPROSES", "SIAP_DIAMBIL", "SELESAI"] as const;
export const ACTIVE_REFUND_STATUSES = [
  "DIMINTA",
  "MENGIRIM",
  "DITERIMA",
  "TIDAK_PASTI",
  "PARTIAL_REVIEW",
] as const;

export function resolveRefundChannel(
  paymentType?: string | null,
  _acquirer?: string | null
): RefundChannelValue {
  const pt = (paymentType ?? "").trim().toLowerCase();
  if (pt === "gopay" || pt === "qris" || pt === "shopeepay") {
    return "MIDTRANS_DIRECT";
  }
  if (pt === "dana" || pt === "ovo") {
    return "MIDTRANS_STANDARD";
  }
  return "MANUAL";
}

export interface RefundWindowInfo {
  days: number | null;
  label: string;
  note: string | null;
}

export function getRefundWindowInfo(
  paymentType?: string | null,
  acquirer?: string | null
): RefundWindowInfo {
  const pt = (paymentType ?? "").trim().toLowerCase();
  const acq = (acquirer ?? "").trim().toLowerCase();

  if (pt === "qris") {
    if (acq.includes("shopeepay") || acq.includes("airpay")) {
      return {
        days: 365,
        label: "365 hari (ShopeePay) / 7 hari (aplikasi lain)",
        note: "Jika dibayar dari aplikasi selain ShopeePay, batas refund hanya 7 hari.",
      };
    }
    return {
      days: 45,
      label: "45 hari (GoPay) / 7 hari (aplikasi lain)",
      note: "Jika dibayar dari aplikasi selain GoPay, batas refund hanya 7 hari.",
    };
  }
  if (pt === "gopay") {
    return {
      days: 45,
      label: "45 hari",
      note: "GoPay Coins dapat berlaku hingga 90 hari.",
    };
  }
  if (pt === "dana") {
    return { days: 45, label: "45 hari", note: null };
  }
  if (pt === "ovo") {
    return { days: 7, label: "7 hari", note: "Batas OVO merchant reguler." };
  }
  if (pt === "shopeepay") {
    return {
      days: 365,
      label: "365 hari",
      note: "ShopeePay menolak direct refund pukul 23.55–06.00 WIB.",
    };
  }
  return {
    days: null,
    label: "Manual",
    note: "Metode pembayaran ini tidak mendukung refund API Midtrans.",
  };
}

/**
 * ShopeePay rejects direct refund requests between 23:55 and 06:00 WIB (UTC+7).
 */
export function isShopeePayMaintenanceWindow(nowUtc: Date = new Date()): boolean {
  const wib = new Date(nowUtc.getTime() + 7 * 60 * 60 * 1000);
  const minutes = wib.getUTCHours() * 60 + wib.getUTCMinutes();
  return minutes >= 23 * 60 + 55 || minutes < 6 * 60;
}

/**
 * Generates a Midtrans-safe `refund_key` containing only [a-zA-Z0-9_-], max 64 chars.
 */
export function generateRefundKey(orderCode: string, suffix = "1"): string {
  const cleanCode = orderCode.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "ORDER";
  const cleanSuffix = suffix.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 14) || "1";
  return `RF-${cleanCode}-${cleanSuffix}`.slice(0, 64);
}

/**
 * Returns true if the first refund attempt was more than 7 days ago,
 * requiring a new `refund_key` ONLY after Get Status confirms no refund exists.
 */
export function isRefundKeyExpiredForRetry(
  firstAttemptAt: Date | null | undefined,
  now: Date = new Date()
): boolean {
  if (!firstAttemptAt) return false;
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  return now.getTime() - firstAttemptAt.getTime() >= sevenDaysMs;
}

export interface RefundEligibility {
  allowed: boolean;
  canUseApi: boolean;
  channel: RefundChannelValue;
  blockedReason: string | null;
  requiresPaidKopsuConfirm: boolean;
  requiresKopsuCancelFirst: boolean;
  windowDays: number | null;
  windowRemainingDays: number | null;
  windowLabel: string;
  isWindowExpired: boolean;
  isShopeePayMaintenance: boolean;
  warnings: string[];
}

export function evaluateRefundEligibility(input: {
  orderStatus: string;
  paymentType?: string | null;
  acquirer?: string | null;
  paymentStatus?: string | null;
  settlementTime?: Date | null;
  paidAt?: Date | null;
  refundStatus?: string | null;
  now?: Date;
}): RefundEligibility {
  const now = input.now ?? new Date();
  const channel = resolveRefundChannel(input.paymentType, input.acquirer);
  const windowInfo = getRefundWindowInfo(input.paymentType, input.acquirer);
  const warnings: string[] = [];

  const isShopeePay =
    (input.paymentType ?? "").toLowerCase() === "shopeepay" ||
    ((input.paymentType ?? "").toLowerCase() === "qris" &&
      (input.acquirer ?? "").toLowerCase().includes("shopeepay"));
  const maintenance = isShopeePay && isShopeePayMaintenanceWindow(now);

  const baseTime = input.settlementTime ?? input.paidAt ?? null;
  let windowRemainingDays: number | null = null;
  let isWindowExpired = false;
  if (windowInfo.days !== null && baseTime) {
    const elapsedDays = Math.floor((now.getTime() - baseTime.getTime()) / (24 * 60 * 60 * 1000));
    windowRemainingDays = windowInfo.days - elapsedDays;
    isWindowExpired = windowRemainingDays < 0;
  }

  if (windowInfo.note) warnings.push(windowInfo.note);
  if (maintenance) {
    warnings.push("Saat ini dalam jam maintenance ShopeePay (23.55–06.00 WIB).");
  }
  if (isWindowExpired) {
    warnings.push("Batas waktu refund API telah terlewati; gunakan jalur manual jika diperlukan.");
  }

  const requiresPaidKopsuConfirm = (PAID_KOPSU_STATUSES as readonly string[]).includes(
    input.orderStatus
  );
  if (requiresPaidKopsuConfirm) {
    warnings.push("Order sudah dibayar/diproses di Kopsu. Modal Kopsu akan menjadi kerugian.");
  }

  const requiresKopsuCancelFirst = input.orderStatus === "MENUNGGU_BAYAR_KOPSU";
  if (requiresKopsuCancelFirst) {
    warnings.push("Server akan memeriksa dan membatalkan order Kopsu sebelum memanggil refund.");
  }

  let blockedReason: string | null = null;
  if (input.orderStatus === "DIREFUND") {
    blockedReason = "Order sudah di-refund.";
  } else if (input.orderStatus === "MENGIRIM_KE_KOPSU") {
    blockedReason = "Hasil pengiriman ke Kopsu belum pasti (in_doubt). Sinkronkan Kopsu dulu.";
  } else if (
    ["MENUNGGU_PEMBAYARAN", "KEDALUWARSA", "DIBATALKAN"].includes(input.orderStatus)
  ) {
    blockedReason = "Order belum dibayar / kedaluwarsa / dibatalkan sehingga tidak dapat di-refund.";
  } else if (input.refundStatus === "MENGIRIM") {
    blockedReason = "Permintaan refund sedang dikirim ke Midtrans.";
  } else if (input.refundStatus === "TERKONFIRMASI") {
    blockedReason = "Refund sudah terkonfirmasi.";
  } else if (input.refundStatus === "PARTIAL_REVIEW") {
    blockedReason = "Terdeteksi partial_refund di luar aplikasi. Tinjau manual terlebih dahulu.";
  }

  const allowed = blockedReason === null;
  const paymentIsSettled =
    !input.paymentStatus || input.paymentStatus.toLowerCase() === "settlement";
  const canUseApi =
    allowed &&
    channel !== "MANUAL" &&
    !isWindowExpired &&
    !maintenance &&
    paymentIsSettled;

  return {
    allowed,
    canUseApi,
    channel,
    blockedReason,
    requiresPaidKopsuConfirm,
    requiresKopsuCancelFirst,
    windowDays: windowInfo.days,
    windowRemainingDays,
    windowLabel: windowInfo.label,
    isWindowExpired,
    isShopeePayMaintenance: maintenance,
    warnings,
  };
}
