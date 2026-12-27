export function formatWib(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "short",
    timeStyle: "short",
  });
}

export function readCsrfCookie(): string {
  const m = document.cookie.match(/(?:^|;\s*)jasdor_admin_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}

export function formatOrderActionNotice(
  orderCode: string,
  action: string,
  data: Record<string, unknown>
): { text: string; tone: "success" | "warning" } {
  const result =
    data.result && typeof data.result === "object"
      ? (data.result as Record<string, unknown>)
      : null;

  if (action === "sync_kopsu") {
    const status = typeof result?.status === "string" ? result.status : "tidak diketahui";
    if (status === "unchanged") {
      return {
        text: `Sinkron Kopsu ${orderCode}: status tidak berubah.`,
        tone: "warning",
      };
    }
    return {
      text: `Sinkron Kopsu ${orderCode}: status order sekarang ${status}.`,
      tone: "success",
    };
  }

  if (action === "resend_kopsu" || action === "approve_and_send_kopsu") {
    const claimed = result?.claimed === true;
    const status = typeof result?.status === "string" ? result.status : "tidak diketahui";
    const note = typeof result?.note === "string" ? result.note : "";
    const kopsuOrderId = typeof result?.kopsuOrderId === "string" ? result.kopsuOrderId : "";
    if (!claimed) {
      return {
        text: `Order ${orderCode} tidak dikirim ke Kopsu: ${note || "order sudah diklaim."}`,
        tone: "warning",
      };
    }
    if (note === "in_doubt") {
      return {
        text: `Pengiriman ${orderCode} ke Kopsu belum pasti (in_doubt). Sinkronkan beberapa saat lagi.`,
        tone: "warning",
      };
    }
    return {
      text: `Order ${orderCode} dikirim ke Kopsu (status: ${status}${kopsuOrderId ? `, ID: ${kopsuOrderId}` : ""}).`,
      tone: "success",
    };
  }

  if (action === "mark_ready") {
    return { text: `Order ${orderCode} ditandai Siap Diambil (SIAP_DIAMBIL).`, tone: "success" };
  }
  if (action === "mark_done") {
    return { text: `Order ${orderCode} ditandai Selesai (SELESAI).`, tone: "success" };
  }
  if (action === "cancel_unpaid") {
    return { text: `Order ${orderCode} dibatalkan (DIBATALKAN).`, tone: "success" };
  }
  if (action === "mark_need_refund") {
    return {
      text: `Order ${orderCode} dipindahkan ke antrean Perlu Refund (PERLU_REFUND).`,
      tone: "success",
    };
  }

  if (action === "refund_check") {
    const midtransStatus =
      typeof data.midtransStatus === "string" ? data.midtransStatus : "tidak diketahui";
    const refundStatus = typeof data.status === "string" ? data.status : "-";
    const orderStatus = typeof data.orderStatus === "string" ? data.orderStatus : "-";
    const confirmed = Boolean(data.bankConfirmedAt);
    return {
      text: `Cek refund ${orderCode}: Midtrans "${midtransStatus}", status refund ${refundStatus}${confirmed ? " (terkonfirmasi bank)" : ""}, status order ${orderStatus}.`,
      tone: refundStatus === "TIDAK_PASTI" || refundStatus === "GAGAL" ? "warning" : "success",
    };
  }

  if (action === "refund") {
    const refundStatus = typeof data.refundStatus === "string" ? data.refundStatus : "-";
    const orderStatus = typeof data.orderStatus === "string" ? data.orderStatus : "-";
    const statusCode = typeof data.statusCode === "string" ? data.statusCode : "";
    const msg = typeof data.message === "string" ? data.message : "";
    if (data.alreadyRefunded === true) {
      return {
        text: `Order ${orderCode} sudah di-refund sebelumnya di Midtrans (status order: ${orderStatus}).`,
        tone: "warning",
      };
    }
    if (data.ok === true) {
      return {
        text: `Refund Midtrans ${orderCode} diterima${statusCode ? ` (${statusCode})` : ""} — refund ${refundStatus}, order ${orderStatus}.`,
        tone: "success",
      };
    }
    return {
      text: `Refund Midtrans ${orderCode} belum berhasil${statusCode ? ` (${statusCode})` : ""}: ${msg || "periksa status."} (status refund: ${refundStatus}).`,
      tone: "warning",
    };
  }

  if (action === "refund_manual" || action === "complete_refund") {
    return {
      text: `Refund manual ${orderCode} berhasil dicatat dan order ditandai Direfund (DIREFUND).`,
      tone: "success",
    };
  }

  if (typeof data.message === "string" && data.message.trim()) {
    return { text: `${orderCode}: ${data.message.trim()}`, tone: "success" };
  }
  return { text: `Aksi "${action}" untuk order ${orderCode} selesai.`, tone: "success" };
}
