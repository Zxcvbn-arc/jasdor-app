"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ExternalLink, RefreshCw, Star } from "lucide-react";
import { toast } from "sonner";
import { StoreShell } from "@/components/layout/StoreShell";
import { Headbar } from "@/components/layout/Headbar";
import { Callout } from "@/components/ui/Callout";
import { formatRupiah } from "@/lib/format";

interface CustomerOrderView {
  code: string;
  status: string;
  merchantId: string;
  outletName: string;
  totalSellIdr: number;
  queueNumber: string | null;
  expiresAt: string;
  createdAt: string;
  items: Array<{
    productName: string;
    options: Record<string, string>;
    note: string | null;
    qty: number;
    unitSellIdr: number;
  }>;
  payment: {
    status: string;
    snapRedirectUrl?: string | null;
    paidAt?: string | null;
  } | null;
  review: {
    rating: number;
    comment: string | null;
    createdAt: string;
  } | null;
  refund?: {
    status: string;
    confirmed: boolean;
    processedAt: string | null;
  } | null;
}

const STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  MENUNGGU_PEMBAYARAN: { label: "Menunggu pembayaran", cls: "bg-[#e0eeff] text-[#175cd3]" },
  DIBAYAR: { label: "Pembayaran diterima", cls: "bg-[#d6f5e9] text-[#065844]" },
  MENGIRIM_KE_KOPSU: { label: "Sedang dikirim ke outlet", cls: "bg-[#fff1d6] text-[#8a5a00]" },
  MENUNGGU_BAYAR_KOPSU: { label: "Sedang diproses admin", cls: "bg-[#fff1d6] text-[#8a5a00]" },
  DIPROSES: { label: "Sedang dibuat outlet", cls: "bg-[#d6f5e9] text-[#065844]" },
  SIAP_DIAMBIL: { label: "Siap diambil!", cls: "bg-[#08775c] text-white" },
  SELESAI: { label: "Selesai", cls: "bg-[#d6f5e9] text-[#065844]" },
  KEDALUWARSA: { label: "Kedaluwarsa", cls: "bg-red-100 text-[#b42318]" },
  GAGAL_KOPSU: { label: "Menunggu tindak lanjut admin", cls: "bg-[#fff1d6] text-[#8a5a00]" },
  PERLU_REFUND: { label: "Pengembalian dana diproses", cls: "bg-red-100 text-[#b42318]" },
  DIREFUND: { label: "Dana dikembalikan", cls: "bg-slate-200 text-slate-700" },
  DIBATALKAN: { label: "Dibatalkan", cls: "bg-red-100 text-[#b42318]" },
};

function formatJakarta(iso: string) {
  return new Date(iso).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function PesananContent() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token")?.trim() || "";

  const [tokenInput, setTokenInput] = useState(initialToken);
  const [activeToken, setActiveToken] = useState(initialToken);
  const [recentTokens, setRecentTokens] = useState<string[]>([]);
  const [order, setOrder] = useState<CustomerOrderView | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const raw = localStorage.getItem("jasdor_recent_order_tokens");
        const list: string[] = raw ? JSON.parse(raw) : [];
        setRecentTokens(Array.isArray(list) ? list : []);
        if (!initialToken && list.length > 0) {
          setActiveToken(list[0]);
          setTokenInput(list[0]);
        }
      } catch {
        // ignore storage errors
      }
    }, 0);
    return () => clearTimeout(id);
  }, [initialToken]);

  const fetchOrder = useCallback(async (token: string, silent = false) => {
    if (!token) return;
    if (!silent) setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(token)}`, { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setOrder(null);
        if (!silent) setError(data?.error?.message || "Pesanan tidak ditemukan.");
        return;
      }
      setOrder(data as CustomerOrderView);
    } catch {
      if (!silent) setError("Gagal mengambil data pesanan dari server.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeToken) return;
    const init = setTimeout(() => {
      void fetchOrder(activeToken);
    }, 0);
    const timer = setInterval(() => {
      void fetchOrder(activeToken, true);
    }, 6000);
    return () => {
      clearTimeout(init);
      clearInterval(timer);
    };
  }, [activeToken, fetchOrder]);

  const handleRefreshStatus = async () => {
    if (!activeToken || refreshing) return;
    setRefreshing(true);
    setError("");
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(activeToken)}/refresh`, {
        method: "POST",
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        toast(data?.error?.message || "Gagal memeriksa status pembayaran ke Midtrans.");
      } else if (data?.updated) {
        toast("Status pesanan berhasil diperbarui.");
      } else if (data?.message) {
        toast(data.message);
      } else if (data?.checked) {
        toast("Status pembayaran masih menunggu di Midtrans.");
      } else {
        toast("Status pesanan sudah terbaru.");
      }
      await fetchOrder(activeToken, true);
    } catch {
      toast("Gagal menghubungi server untuk memperbarui status.");
    } finally {
      setRefreshing(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeToken || submittingReview) return;
    setSubmittingReview(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(activeToken)}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, comment }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data?.error?.message || "Gagal mengirim review.");
        return;
      }
      toast("Terima kasih atas ulasanmu!");
      fetchOrder(activeToken, true);
    } catch {
      toast("Tidak dapat mengirim review.");
    } finally {
      setSubmittingReview(false);
    }
  };

  const statusMeta = order
    ? STATUS_LABELS[order.status] ?? { label: order.status, cls: "bg-[#d6f5e9] text-[#065844]" }
    : null;

  return (
    <StoreShell>
      <Headbar backHref="back" kicker="Lacak" title="Pesanan saya" />

      <div className="space-y-4 px-[18px] py-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setActiveToken(tokenInput.trim());
          }}
          className="space-y-3 rounded-[24px] bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)]"
        >
          <label htmlFor="order-token" className="block text-[13px] font-extrabold text-[#0f3b30]">
            Token pesanan
          </label>
          <input
            id="order-token"
            type="text"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="Tempel token akses pesanan..."
            className="min-h-11 w-full rounded-full border-[1.5px] border-[#e4f4ef] bg-white px-4 text-[14px] font-semibold text-[#0f3b30] outline-none focus:border-[#08775c]"
          />
          <button
            type="submit"
            className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-full bg-[#08775c] px-4 text-[14px] font-extrabold text-white"
          >
            Lacak pesanan
          </button>

          {recentTokens.length > 1 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {recentTokens.slice(0, 5).map((t, idx) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTokenInput(t);
                    setActiveToken(t);
                  }}
                  className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold ${
                    activeToken === t ? "bg-[#08775c] text-white" : "bg-[#f2fcf8] text-[#065844]"
                  }`}
                >
                  Pesanan #{idx + 1}
                </button>
              ))}
            </div>
          )}
        </form>

        {loading && !order && (
          <div className="rounded-[24px] bg-white p-5 text-center text-[13px] text-[#53756c]">
            Memuat status pesanan dari server...
          </div>
        )}

        {error && <Callout tone="warning" title="Info" description={error} />}

        {order && statusMeta && (
          <div className="space-y-3 rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#065844]">
                {order.code}
              </span>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${statusMeta.cls}`}>
                {statusMeta.label}
              </span>
            </div>

            <div>
              <p className="m-0 text-[16px] font-extrabold text-[#0f3b30]">{order.outletName}</p>
              <p className="m-0 text-[12px] text-[#53756c]">
                {formatJakarta(order.createdAt)} WIB
              </p>
            </div>

            {order.queueNumber && (
              <div className="rounded-[16px] bg-[#d6f5e9] p-3 text-center">
                <span className="block text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#065844]">
                  Nomor Antrean
                </span>
                <span className="text-[22px] font-extrabold text-[#0f3b30]">
                  {order.queueNumber}
                </span>
              </div>
            )}

            <ul className="m-0 space-y-2 border-t border-[#dbefe8] pt-3 text-[13px]">
              {order.items.map((item, i) => (
                <li key={i} className="flex justify-between gap-2">
                  <span className="text-[#53756c]">
                    {item.qty}× {item.productName}
                    {item.note ? <em className="block text-[11px]">Catatan: {item.note}</em> : null}
                  </span>
                  <span className="font-bold text-[#0f3b30]">
                    {formatRupiah(item.unitSellIdr * item.qty)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="flex justify-between border-t border-[#dbefe8] pt-3 text-[15px] font-extrabold text-[#0f3b30]">
              <span>Total</span>
              <span>{formatRupiah(order.totalSellIdr)}</span>
            </div>

            {order.refund && (order.status === "PERLU_REFUND" || order.status === "DIREFUND") && (
              <div className="rounded-2xl bg-[#f2fcf8] p-3 text-[12px] text-[#065844]">
                <p className="m-0 font-extrabold">
                  {order.refund.confirmed ? "Dana dikembalikan" : "Pengembalian dana diproses"}
                </p>
                {order.refund.processedAt && (
                  <p className="m-0 mt-0.5 text-[11px] text-[#53756c]">
                    {formatJakarta(order.refund.processedAt)} WIB
                  </p>
                )}
              </div>
            )}

            {order.status === "MENUNGGU_PEMBAYARAN" && order.payment?.snapRedirectUrl && (
              <a
                href={order.payment.snapRedirectUrl}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#08775c] px-4 text-[14px] font-extrabold text-white no-underline"
              >
                <ExternalLink size={15} />
                Lanjutkan pembayaran
              </a>
            )}

            <button
              type="button"
              disabled={refreshing}
              onClick={handleRefreshStatus}
              className="inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#f2fcf8] px-4 text-[12px] font-extrabold text-[#065844] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />
              {refreshing ? "Memeriksa status..." : "Perbarui status"}
            </button>

            {order.status === "SELESAI" && !order.review && (
              <form onSubmit={handleSubmitReview} className="space-y-3 border-t border-[#dbefe8] pt-4">
                <p className="m-0 text-[13px] font-extrabold text-[#0f3b30]">
                  Beri ulasan pesanan ini
                </p>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="cursor-pointer p-1"
                      aria-label={`${star} bintang`}
                    >
                      <Star
                        size={24}
                        className={star <= rating ? "fill-amber-400 text-amber-400" : "text-slate-300"}
                      />
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Tulis pengalamanmu (opsional)..."
                  className="w-full rounded-2xl border-[1.5px] border-[#e4f4ef] p-3 text-[13px] text-[#0f3b30] outline-none focus:border-[#08775c]"
                />
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="min-h-10 w-full cursor-pointer rounded-full bg-[#0f3b30] px-4 text-[13px] font-extrabold text-white disabled:opacity-55"
                >
                  {submittingReview ? "Mengirim..." : "Kirim ulasan"}
                </button>
              </form>
            )}

            {order.review && (
              <div className="rounded-2xl bg-[#f2fcf8] p-3 text-[12px]">
                <p className="m-0 font-extrabold text-[#0f3b30]">
                  Ulasanmu: {"★".repeat(order.review.rating)}
                </p>
                {order.review.comment && (
                  <p className="m-0 mt-1 text-[#53756c]">{order.review.comment}</p>
                )}
              </div>
            )}
          </div>
        )}

        <Callout
          tone="info"
          title="Status diambil langsung dari server"
          description="Halaman redirect pembayaran bukan bukti lunas. Status diperbarui otomatis setelah server mengonfirmasi pembayaran ke Midtrans."
        />
      </div>
    </StoreShell>
  );
}

export default function PesananPage() {
  return (
    <Suspense fallback={null}>
      <PesananContent />
    </Suspense>
  );
}
