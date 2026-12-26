import type { OrderStatusValue } from "../orderState";

export interface NotificationOrderContext {
  id: bigint;
  code: string;
  accessToken: string;
  status: OrderStatusValue;
  merchantId: string;
  outletName: string;
  customerName: string;
  customerWhatsapp: string;
  totalSellIdr: bigint;
  totalCostIdr: bigint;
  actualCostIdr?: bigint | null;
  kopsuQueueNumber?: string | null;
  kopsuErrorCode?: string | null;
  kopsuErrorMessage?: string | null;
  kopsuBillExpiresAt?: Date | null;
  expiresAt?: Date | null;
  baseUrl?: string;
  autoDispatchToKopsu?: boolean;
}

const RETRY_DELAYS_MS = [0, 60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000] as const;
export const MAX_NOTIFICATION_ATTEMPTS = 5;

export function computeNextRetryDate(attemptCount: number, now = new Date()): Date {
  const idx = Math.min(Math.max(attemptCount, 0), RETRY_DELAYS_MS.length - 1);
  return new Date(now.getTime() + RETRY_DELAYS_MS[idx]);
}

export function normalizeWhatsAppNumber(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith("8")) {
    return `62${digits}`;
  }
  return digits;
}

export function escapeTelegramHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatIdr(amount: bigint): string {
  return `Rp${Number(amount).toLocaleString("id-ID")}`;
}

function formatWib(date: Date | null | undefined): string | null {
  if (!date) return null;
  return (
    new Date(date).toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      dateStyle: "short",
      timeStyle: "short",
    }) + " WIB"
  );
}

function buildTrackUrl(baseUrl: string | undefined, accessToken: string): string | null {
  const clean = baseUrl?.trim().replace(/\/$/, "");
  if (!clean) return null;
  return `${clean}/pesanan?token=${encodeURIComponent(accessToken)}`;
}

function buildAdminUrl(baseUrl: string | undefined): string | null {
  const clean = baseUrl?.trim().replace(/\/$/, "");
  if (!clean) return null;
  return `${clean}/admin`;
}

export function buildDedupeKey(
  channel: "telegram" | "whatsapp",
  orderId: bigint,
  eventType: string,
  recipientSuffix?: string
): string {
  const base = `${channel}:${String(orderId)}:${eventType}`;
  return (recipientSuffix ? `${base}:${recipientSuffix}` : base).slice(0, 128);
}

/**
 * Builds HTML-formatted Telegram message for admin operational alerts.
 * Returns null if this event does not require a Telegram notification.
 */
export function buildTelegramAdminMessage(
  ctx: NotificationOrderContext,
  eventType: OrderStatusValue
): string | null {
  const code = escapeTelegramHtml(ctx.code);
  const outlet = escapeTelegramHtml(ctx.outletName);
  const merchant = escapeTelegramHtml(ctx.merchantId.toUpperCase());
  const customer = escapeTelegramHtml(ctx.customerName);
  const adminUrl = buildAdminUrl(ctx.baseUrl);
  const adminLinkLine = adminUrl ? `\nBuka Admin: ${escapeTelegramHtml(adminUrl)}` : "";

  switch (eventType) {
    case "DIBAYAR": {
      const isManual = ctx.autoDispatchToKopsu === false;
      return (
        `<b>[DIBAYAR] Order ${code}</b>\n` +
        `Brand/Outlet: ${merchant} - ${outlet}\n` +
        `Pelanggan: ${customer}\n` +
        `Total Jual: ${formatIdr(ctx.totalSellIdr)}\n` +
        (isManual
          ? `Status: Pembayaran Midtrans lunas. <b>Mode Manual aktif</b> — buka /admin untuk menyetujui & mengirim pesanan ke Kopsu.`
          : `Status: Pembayaran Midtrans lunas, siap diteruskan ke Kopsu.`) +
        adminLinkLine
      );
    }

    case "MENUNGGU_BAYAR_KOPSU": {
      const cost = ctx.actualCostIdr ?? ctx.totalCostIdr;
      const billExp = formatWib(ctx.kopsuBillExpiresAt);
      return (
        `<b>[PERLU BAYAR KOPSU] Order ${code}</b>\n` +
        `Brand/Outlet: ${merchant} - ${outlet}\n` +
        `Tagihan Modal: ${formatIdr(cost)} (Jual: ${formatIdr(ctx.totalSellIdr)})\n` +
        (billExp ? `Batas Bayar Kopsu: ${escapeTelegramHtml(billExp)}\n` : "") +
        `Segera bayar tagihan Kopsu di dashboard admin.` +
        adminLinkLine
      );
    }

    case "DIPROSES":
      return (
        `<b>[DIPROSES] Order ${code}</b>\n` +
        `Outlet: ${merchant} - ${outlet}\n` +
        (ctx.kopsuQueueNumber ? `Antrean: ${escapeTelegramHtml(ctx.kopsuQueueNumber)}\n` : "") +
        `Pesanan sedang dibuat oleh outlet.`
      );

    case "SELESAI":
      return (
        `<b>[SELESAI] Order ${code}</b>\n` +
        `Outlet: ${merchant} - ${outlet}\n` +
        `Total Jual: ${formatIdr(ctx.totalSellIdr)}`
      );

    case "GAGAL_KOPSU": {
      const errCode = ctx.kopsuErrorCode ? escapeTelegramHtml(ctx.kopsuErrorCode) : "-";
      const errMsg = ctx.kopsuErrorMessage ? escapeTelegramHtml(ctx.kopsuErrorMessage) : "-";
      return (
        `<b>[GAGAL KOPSU] Order ${code}</b>\n` +
        `Brand/Outlet: ${merchant} - ${outlet}\n` +
        `Kode Error: <code>${errCode}</code>\n` +
        `Pesan: ${errMsg}\n` +
        `Perlu tindak lanjut admin (kirim ulang atau refund).` +
        adminLinkLine
      );
    }

    case "PERLU_REFUND":
      return (
        `<b>[PERLU REFUND] Order ${code}</b>\n` +
        `Brand/Outlet: ${merchant} - ${outlet}\n` +
        `Pelanggan: ${customer}\n` +
        `Nominal Refund: ${formatIdr(ctx.totalSellIdr)}` +
        adminLinkLine
      );

    case "DIREFUND":
      return (
        `<b>[DIREFUND] Order ${code}</b>\n` +
        `Nominal: ${formatIdr(ctx.totalSellIdr)} telah ditandai selesai.`
      );

    default:
      return null;
  }
}

/**
 * Builds customer-safe WhatsApp message.
 * STRICT: Never include cost price, margin, Kopsu payment QR/link, Kopsu receipt, or internal Kopsu error details.
 */
export function buildWhatsAppCustomerMessage(
  ctx: NotificationOrderContext,
  eventType: OrderStatusValue,
  options?: { sendPendingPayment?: boolean }
): string | null {
  const trackUrl = buildTrackUrl(ctx.baseUrl, ctx.accessToken);
  const trackLine = trackUrl ? `\n\nCek status pesanan:\n${trackUrl}` : "";

  switch (eventType) {
    case "MENUNGGU_PEMBAYARAN": {
      if (!options?.sendPendingPayment) return null;
      const exp = formatWib(ctx.expiresAt);
      return (
        `Halo ${ctx.customerName}, pesanan *${ctx.code}* di *${ctx.outletName}* sudah dibuat.\n` +
        `Total pembayaran: *${formatIdr(ctx.totalSellIdr)}*` +
        (exp ? `\nBatas waktu bayar: ${exp}` : "") +
        trackLine
      );
    }

    case "DIBAYAR":
      return (
        `Halo ${ctx.customerName}, pembayaran untuk pesanan *${ctx.code}* (${formatIdr(ctx.totalSellIdr)}) sudah kami terima.\n` +
        (ctx.autoDispatchToKopsu === false
          ? `Pesananmu di *${ctx.outletName}* sedang menunggu konfirmasi admin untuk diteruskan ke outlet.`
          : `Pesananmu di *${ctx.outletName}* sedang diteruskan ke outlet.`) +
        trackLine
      );

    case "DIPROSES":
      return (
        `Pesanan *${ctx.code}* sedang dibuat di *${ctx.outletName}*!` +
        (ctx.kopsuQueueNumber ? `\nNomor antrean: *${ctx.kopsuQueueNumber}*` : "") +
        trackLine
      );

    case "SIAP_DIAMBIL":
      return (
        `Pesanan *${ctx.code}* di *${ctx.outletName}* sudah *SIAP DIAMBIL*!` +
        (ctx.kopsuQueueNumber ? `\nNomor antrean: *${ctx.kopsuQueueNumber}*` : "") +
        `\nSilakan ambil langsung di outlet ya.` +
        trackLine
      );

    case "SELESAI":
      return (
        `Terima kasih ${ctx.customerName}! Pesanan *${ctx.code}* di *${ctx.outletName}* telah selesai.\n` +
        `Kalau sempat, yuk beri ulasan singkat untuk pesananmu.` +
        trackLine
      );

    case "GAGAL_KOPSU":
      return (
        `Halo ${ctx.customerName}, pesanan *${ctx.code}* di *${ctx.outletName}* saat ini sedang ditindaklanjuti oleh tim admin kami.\n` +
        `Kami akan segera mengabari perkembangan atau proses refund jika diperlukan.` +
        trackLine
      );

    case "PERLU_REFUND":
      return (
        `Halo ${ctx.customerName}, pesanan *${ctx.code}* masuk ke antrean proses refund sebesar *${formatIdr(ctx.totalSellIdr)}*. Tim kami akan segera memprosesnya.` +
        trackLine
      );

    case "DIREFUND":
      return (
        `Halo ${ctx.customerName}, refund untuk pesanan *${ctx.code}* sebesar *${formatIdr(ctx.totalSellIdr)}* telah selesai diproses.` +
        trackLine
      );

    case "KEDALUWARSA":
      return (
        `Halo ${ctx.customerName}, batas waktu pembayaran untuk pesanan *${ctx.code}* telah berakhir sehingga pesanan dibatalkan otomatis.` +
        trackLine
      );

    case "DIBATALKAN":
      return (
        `Halo ${ctx.customerName}, pesanan *${ctx.code}* telah dibatalkan.` +
        trackLine
      );

    default:
      return null;
  }
}
