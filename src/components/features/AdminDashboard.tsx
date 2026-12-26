"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ExternalLink, LogOut, RefreshCw, X } from "lucide-react";
import { formatRupiah } from "@/lib/format";

type Tab = "ringkasan" | "transaksi" | "pelanggan" | "review" | "markup";

interface DashboardData {
  days: number;
  kpi: {
    revenueIdr: number;
    costIdr: number;
    gatewayFeeIdr: number;
    gatewayFeeIsEstimate: boolean;
    netProfitIdr: number;
    refundedLossIdr: number;
    totalOrders: number;
    revenueOrders: number;
    newCustomers: number;
    repeatCustomers: number;
    reviewCount: number;
    avgRating: number;
    waitingKopsuCount: number;
    awaitingApprovalCount: number;
    problemCount: number;
    autoDispatchToKopsu: boolean;
    pendingRefundCount: number;
  };
  daily: Array<{ date: string; revenue: number; orders: number }>;
}

interface AdminOrderRow {
  id: string;
  code: string;
  kopsuOrderId: string | null;
  status: string;
  outletName: string;
  customerName: string;
  customerWhatsapp: string;
  totalCostIdr: number;
  totalSellIdr: number;
  markupPercent: number;
  kopsuPayment: { type?: string; qr_image?: string; url?: string } | null;
  kopsuBillExpiresAt: string | null;
  kopsuErrorCode: string | null;
  refundStatus: string | null;
  createdAt: string;
}

interface AdminOrderDetail {
  id: string;
  code: string;
  status: string;
  outletName: string;
  idempotencyKey: string | null;
  kopsuOrderId: string | null;
  kopsuPayment: { type?: string; qr_image?: string; url?: string } | null;
  kopsuQueueNumber: string | null;
  kopsuErrorCode: string | null;
  kopsuErrorMessage: string | null;
  markupPercent: number;
  totalCostIdr: number;
  actualCostIdr: number | null;
  totalSellIdr: number;
  customer: { name: string; whatsapp: string };
  items: Array<{ id: string; productName: string; qty: number; unitCostIdr: number; unitSellIdr: number; note: string | null }>;
  history: Array<{ id: string; fromStatus: string | null; toStatus: string; actorType: string; note: string | null; createdAt: string }>;
  payment?: {
    midtransOrderId: string;
    midtransTransactionId: string | null;
    status: string;
    paymentType: string | null;
    acquirer: string | null;
    settlementTime: string | null;
    amountIdr: number;
    paidAt: string | null;
  } | null;
  refundEligibility?: {
    allowed: boolean;
    canUseApi: boolean;
    channel: "MIDTRANS_DIRECT" | "MIDTRANS_STANDARD" | "MANUAL";
    blockedReason: string | null;
    requiresPaidKopsuConfirm: boolean;
    requiresKopsuCancelFirst: boolean;
    windowDays: number | null;
    windowRemainingDays: number | null;
    windowLabel: string;
    isWindowExpired: boolean;
    isShopeePayMaintenance: boolean;
    warnings: string[];
  };
  refund: {
    status: string;
    channel?: string | null;
    refundKey?: string | null;
    amountIdr: number;
    reason: string;
    midtransStatusCode?: string | null;
    midtransMessage?: string | null;
    chargebackId?: string | null;
    attempts?: number;
    firstAttemptAt?: string | null;
    bankConfirmedAt?: string | null;
    manualReference?: string | null;
    needsReview?: boolean;
    proofUrlOrNote: string | null;
    processedAt?: string | null;
  } | null;
}

interface CustomerRow {
  id: string;
  name: string;
  whatsapp: string;
  totalOrders: number;
  paidOrders: number;
  totalSpentIdr: number;
  lastOrderAt: string | null;
}

interface ReviewRow {
  id: string;
  orderCode: string;
  outletName: string;
  customerName: string;
  rating: number;
  comment: string | null;
  isVisible: boolean;
  createdAt: string;
}

interface SettingsData {
  markupPercent: number;
  qrisFeeBps: number;
  autoDispatchToKopsu: boolean;
  feeCoverage: { covered: boolean; warning: string | null };
  examples: Array<{ costIdr: number; sellIdr: number }>;
  notifications?: {
    telegramEnabled: boolean;
    whatsappEnabled: boolean;
    whatsappNotifyPendingPayment: boolean;
    telegramConfigured: boolean;
    whatsappProvider: string;
    whatsappConfigured: boolean;
  };
}

function formatWib(iso: string) {
  return new Date(iso).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "short",
    timeStyle: "short",
  });
}

function readCsrfCookie(): string {
  const m = document.cookie.match(/(?:^|;\s*)jasdor_admin_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}

function formatOrderActionNotice(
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

  if (action === "resend_kopsu") {
    const claimed = result?.claimed === true;
    const status = typeof result?.status === "string" ? result.status : "tidak diketahui";
    const note = typeof result?.note === "string" ? result.note : "";
    const kopsuOrderId = typeof result?.kopsuOrderId === "string" ? result.kopsuOrderId : "";
    if (!claimed) {
      return {
        text: `Order ${orderCode} tidak dikirim ulang ke Kopsu: ${note || "order sudah diklaim."}`,
        tone: "warning",
      };
    }
    if (note === "in_doubt") {
      return {
        text: `Pengiriman ulang ${orderCode} ke Kopsu belum pasti (in_doubt). Sinkronkan beberapa saat lagi.`,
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

export function AdminDashboard({ adminName, adminEmail }: { adminName: string; adminEmail: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("ringkasan");
  const [days, setDays] = useState<1 | 7 | 30>(7);
  const [statusFilter, setStatusFilter] = useState("");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState<"success" | "warning" | "error">("success");

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderDetail | null>(null);
  const [refundProof, setRefundProof] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundConfirmCode, setRefundConfirmCode] = useState("");
  const [refundConfirmPaidKopsu, setRefundConfirmPaidKopsu] = useState(false);
  const [refundMode, setRefundMode] = useState<"none" | "api" | "manual">("none");
  const [refundBusy, setRefundBusy] = useState(false);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [markupInput, setMarkupInput] = useState("15");
  const [feeBpsInput, setFeeBpsInput] = useState("5");
  const [telegramEnabled, setTelegramEnabled] = useState(true);
  const [whatsappEnabled, setWhatsappEnabled] = useState(true);
  const [whatsappNotifyPending, setWhatsappNotifyPending] = useState(false);
  const [autoDispatchToKopsu, setAutoDispatchToKopsu] = useState(true);
  const [testWaPhone, setTestWaPhone] = useState("");
  const [notifTestBusy, setNotifTestBusy] = useState(false);

  const loadDashboard = useCallback(async () => {
    const res = await fetch(`/api/admin/dashboard?days=${days}`, { cache: "no-store" });
    if (res.status === 401) return router.replace("/admin/login");
    if (res.ok) setDashboard(await res.json());
  }, [days, router]);

  const loadOrders = useCallback(async () => {
    const qs = new URLSearchParams();
    if (statusFilter) qs.set("status", statusFilter);
    if (query.trim()) qs.set("q", query.trim());
    const res = await fetch(`/api/admin/orders?${qs.toString()}`, { cache: "no-store" });
    if (res.status === 401) return router.replace("/admin/login");
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders ?? []);
    }
  }, [statusFilter, query, router]);

  const loadCustomers = useCallback(async () => {
    const res = await fetch("/api/admin/customers", { cache: "no-store" });
    if (res.ok) setCustomers((await res.json()).customers ?? []);
  }, []);

  const loadReviews = useCallback(async () => {
    const res = await fetch("/api/admin/reviews", { cache: "no-store" });
    if (res.ok) setReviews((await res.json()).reviews ?? []);
  }, []);

  const loadSettings = useCallback(async () => {
    const res = await fetch("/api/admin/settings", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as SettingsData;
      setSettings(data);
      setMarkupInput(String(data.markupPercent));
      setFeeBpsInput(String(data.qrisFeeBps));
      if (typeof data.autoDispatchToKopsu === "boolean") {
        setAutoDispatchToKopsu(data.autoDispatchToKopsu);
      }
      if (data.notifications) {
        setTelegramEnabled(data.notifications.telegramEnabled);
        setWhatsappEnabled(data.notifications.whatsappEnabled);
        setWhatsappNotifyPending(data.notifications.whatsappNotifyPendingPayment);
      }
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => clearTimeout(t);
  }, [loadDashboard]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (tab === "transaksi") void loadOrders();
      if (tab === "pelanggan") void loadCustomers();
      if (tab === "review") void loadReviews();
      if (tab === "markup") void loadSettings();
    }, 0);
    return () => clearTimeout(t);
  }, [tab, loadOrders, loadCustomers, loadReviews, loadSettings]);

  const openOrderDetail = async (id: string) => {
    const res = await fetch(`/api/admin/orders/${id}`, { cache: "no-store" });
    if (res.ok) {
      setSelectedOrder(await res.json());
      setRefundProof("");
      setRefundReason("");
      setRefundConfirmCode("");
      setRefundConfirmPaidKopsu(false);
      setRefundMode("none");
    }
  };

  const runOrderAction = async (
    id: string,
    action: string,
    extra?: Record<string, unknown>
  ) => {
    setRefundBusy(true);
    try {
      const res = await fetch(`/api/admin/orders/${id}/action`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": readCsrfCookie(),
        },
        body: JSON.stringify({ action, ...(extra ?? {}) }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        const errMsg =
          data.error && typeof data.error === "object"
            ? (data.error as { message?: string }).message
            : undefined;
        setNoticeTone("error");
        setNotice(errMsg || `Aksi "${action}" gagal.`);
        return;
      }
      const orderCode =
        selectedOrder && selectedOrder.id === id ? selectedOrder.code : `#${id}`;
      const feedback = formatOrderActionNotice(orderCode, action, data);
      setNoticeTone(feedback.tone);
      setNotice(feedback.text);
      await Promise.all([openOrderDetail(id), loadOrders(), loadDashboard()]);
    } finally {
      setRefundBusy(false);
    }
  };

  const toggleReview = async (id: string, isVisible: boolean) => {
    const res = await fetch(`/api/admin/reviews/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-csrf-token": readCsrfCookie(),
      },
      body: JSON.stringify({ isVisible }),
    });
    if (res.ok) {
      setNoticeTone("success");
      setNotice(isVisible ? "Review ditampilkan kembali di storefront." : "Review disembunyikan dari storefront.");
      loadReviews();
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-csrf-token": readCsrfCookie(),
      },
      body: JSON.stringify({
        markupPercent: Number(markupInput),
        qrisFeeBps: Number(feeBpsInput),
        telegramEnabled,
        whatsappEnabled,
        whatsappNotifyPendingPayment: whatsappNotifyPending,
        autoDispatchToKopsu,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNoticeTone("error");
      setNotice(data?.error?.message || "Gagal menyimpan pengaturan.");
      return;
    }
    setSettings(data as SettingsData);
    setNoticeTone("success");
    setNotice(
      `Pengaturan disimpan: markup ${data.markupPercent}%, biaya gateway ${data.qrisFeeBps} bps, mode ${data.autoDispatchToKopsu ? "Otomatis" : "Manual"}.`
    );
  };

  const sendTestNotification = async (channel: "telegram" | "whatsapp") => {
    if (notifTestBusy) return;
    setNotifTestBusy(true);
    try {
      const res = await fetch("/api/admin/notifications/test", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": readCsrfCookie(),
        },
        body: JSON.stringify({
          channel,
          recipient: channel === "whatsapp" ? testWaPhone.trim() : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNoticeTone("error");
        setNotice(data?.error?.message || `Gagal mengirim test ${channel}.`);
      } else {
        setNoticeTone("success");
        setNotice(`Test notifikasi ${channel} berhasil dikirim.`);
      }
    } finally {
      setNotifTestBusy(false);
    }
  };

  const logout = async () => {
    await fetch("/api/admin/logout", {
      method: "POST",
      headers: { "x-csrf-token": readCsrfCookie() },
    });
    router.replace("/admin/login");
  };

  const maxRevenue = Math.max(1, ...(dashboard?.daily.map((d) => d.revenue) ?? [1]));

  return (
    <main className="mx-auto min-h-dvh max-w-6xl bg-[#f2fcf8] px-4 py-6 text-[#0f3b30]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
        <div>
          <p className="m-0 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#065844]">
            Dashboard Admin · jasdor
          </p>
          <h1 className="m-0 text-[22px] font-extrabold">Halo, {adminName}</h1>
          <p className="m-0 text-[12px] text-[#53756c]">{adminEmail}</p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-red-50 px-4 py-2 text-[12px] font-extrabold text-[#b42318]"
        >
          <LogOut size={14} /> Keluar
        </button>
      </header>

      <nav className="mt-4 flex flex-wrap gap-2">
        {(
          [
            ["ringkasan", "Ringkasan"],
            ["transaksi", "Transaksi"],
            ["pelanggan", "Pelanggan"],
            ["review", "Review"],
            ["markup", "Markup"],
          ] as Array<[Tab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`cursor-pointer rounded-full px-4 py-2 text-[12px] font-extrabold transition ${
              tab === key ? "bg-[#08775c] text-white" : "bg-white text-[#0f3b30]"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {notice && (
        <div
          className={`mt-3 flex items-center justify-between rounded-2xl px-4 py-2 text-[12px] font-bold ${
            noticeTone === "error"
              ? "bg-red-100 text-[#b42318]"
              : noticeTone === "warning"
                ? "bg-[#fff1d6] text-[#8a5a00]"
                : "bg-[#d6f5e9] text-[#065844]"
          }`}
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} className="cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {tab === "ringkasan" && dashboard && (
        <section className="mt-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex gap-2">
              {([1, 7, 30] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  className={`cursor-pointer rounded-full px-3 py-1.5 text-[12px] font-extrabold ${
                    days === d ? "bg-[#0f3b30] text-white" : "bg-white text-[#53756c]"
                  }`}
                >
                  {d === 1 ? "Hari ini" : `${d} hari`}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${
                  dashboard.kpi.autoDispatchToKopsu
                    ? "bg-[#d6f5e9] text-[#065844]"
                    : "bg-[#fff1d6] text-[#8a5a00]"
                }`}
              >
                Mode: {dashboard.kpi.autoDispatchToKopsu ? "Otomatis" : "Manual"}
              </span>
              <button
                type="button"
                onClick={loadDashboard}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[12px] font-bold text-[#065844]"
              >
                <RefreshCw size={12} /> Refresh
              </button>
            </div>
          </div>

          {(dashboard.kpi.awaitingApprovalCount > 0 || dashboard.kpi.waitingKopsuCount > 0 || dashboard.kpi.problemCount > 0) && (
            <div className="flex flex-wrap gap-2">
              {dashboard.kpi.awaitingApprovalCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter("DIBAYAR");
                    setTab("transaksi");
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#e0eeff] px-4 py-2 text-[12px] font-extrabold text-[#175cd3]"
                >
                  <AlertTriangle size={14} />
                  {dashboard.kpi.awaitingApprovalCount} perlu disetujui &amp; dikirim ke Kopsu
                </button>
              )}
              {dashboard.kpi.waitingKopsuCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter("MENUNGGU_BAYAR_KOPSU");
                    setTab("transaksi");
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#fff1d6] px-4 py-2 text-[12px] font-extrabold text-[#8a5a00]"
                >
                  <AlertTriangle size={14} />
                  {dashboard.kpi.waitingKopsuCount} perlu dibayar ke Kopsu
                </button>
              )}
              {dashboard.kpi.problemCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter("PERLU_REFUND");
                    setTab("transaksi");
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-red-100 px-4 py-2 text-[12px] font-extrabold text-[#b42318]"
                >
                  <AlertTriangle size={14} />
                  {dashboard.kpi.problemCount} order bermasalah / refund
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <KpiCard label="Omzet" value={formatRupiah(dashboard.kpi.revenueIdr)} sub={`${dashboard.kpi.revenueOrders} order dibayar`} />
            <KpiCard label="Modal Kopsu" value={formatRupiah(dashboard.kpi.costIdr)} />
            <KpiCard
              label={`Biaya Gateway${dashboard.kpi.gatewayFeeIsEstimate ? " (est.)" : ""}`}
              value={formatRupiah(dashboard.kpi.gatewayFeeIdr)}
            />
            <KpiCard label="Laba Bersih" value={formatRupiah(dashboard.kpi.netProfitIdr)} sub={`Refund: ${formatRupiah(dashboard.kpi.refundedLossIdr)}`} />
            <KpiCard label="Total Order" value={String(dashboard.kpi.totalOrders)} />
            <KpiCard label="Pelanggan" value={`${dashboard.kpi.newCustomers} baru / ${dashboard.kpi.repeatCustomers} repeat`} />
            <KpiCard label="Review" value={`${dashboard.kpi.reviewCount} (${dashboard.kpi.avgRating}★)`} />
            <KpiCard label="Antrean Refund" value={String(dashboard.kpi.pendingRefundCount)} />
          </div>

          <div className="rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
            <h2 className="m-0 mb-3 text-[14px] font-extrabold">Grafik Omzet Harian (WIB)</h2>
            {dashboard.daily.length === 0 ? (
              <p className="m-0 text-[12px] text-[#53756c]">Belum ada omzet pada periode ini.</p>
            ) : (
              <div className="flex h-40 items-end gap-2 overflow-x-auto pb-2">
                {dashboard.daily.map((d) => {
                  const pct = Math.max(6, Math.round((d.revenue / maxRevenue) * 100));
                  return (
                    <div key={d.date} className="flex min-w-[44px] flex-1 flex-col items-center gap-1">
                      <span className="text-[10px] font-bold text-[#065844]">{d.orders}</span>
                      <div
                        className="w-full rounded-t-lg bg-[#08775c]"
                        style={{ height: `${pct}%` }}
                        title={`${d.date}: ${formatRupiah(d.revenue)}`}
                      />
                      <span className="text-[10px] text-[#53756c]">{d.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {tab === "transaksi" && (
        <section className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari kode / WA / nama / outlet..."
              className="min-h-10 rounded-full border border-[#dbefe8] bg-white px-4 text-[13px]"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-10 rounded-full border border-[#dbefe8] bg-white px-4 text-[13px]"
            >
              <option value="">Semua status</option>
              <option value="MENUNGGU_BAYAR_KOPSU">Perlu dibayar ke Kopsu</option>
              <option value="MENUNGGU_PEMBAYARAN">Menunggu pembayaran</option>
              <option value="DIBAYAR">Perlu Disetujui (Dibayar)</option>
              <option value="MENGIRIM_KE_KOPSU">Mengirim ke Kopsu</option>
              <option value="DIPROSES">Diproses</option>
              <option value="SIAP_DIAMBIL">Siap diambil</option>
              <option value="SELESAI">Selesai</option>
              <option value="GAGAL_KOPSU">Gagal Kopsu</option>
              <option value="PERLU_REFUND">Perlu refund</option>
              <option value="DIREFUND">Direfund</option>
              <option value="KEDALUWARSA">Kedaluwarsa</option>
            </select>
            <button
              type="button"
              onClick={loadOrders}
              className="cursor-pointer rounded-full bg-[#08775c] px-4 py-2 text-[12px] font-extrabold text-white"
            >
              Terapkan
            </button>
          </div>

          <div className="overflow-x-auto rounded-[24px] bg-white shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
            <table className="w-full text-left text-[12px]">
              <thead className="border-b border-[#dbefe8] text-[#53756c]">
                <tr>
                  <th className="p-3">Kode</th>
                  <th className="p-3">Pelanggan</th>
                  <th className="p-3">Outlet</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Modal / Jual</th>
                  <th className="p-3">Waktu (WIB)</th>
                  <th className="p-3"></th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-b border-[#f2fcf8]">
                    <td className="p-3 font-extrabold">{o.code}</td>
                    <td className="p-3">
                      <div>{o.customerName}</div>
                      <div className="text-[11px] text-[#53756c]">{o.customerWhatsapp}</div>
                    </td>
                    <td className="p-3">{o.outletName}</td>
                    <td className="p-3">
                      <span className="rounded-full bg-[#f2fcf8] px-2 py-0.5 text-[10px] font-extrabold text-[#065844]">
                        {o.status}
                      </span>
                    </td>
                    <td className="p-3">
                      {formatRupiah(o.totalCostIdr)} / <strong>{formatRupiah(o.totalSellIdr)}</strong>
                    </td>
                    <td className="p-3 text-[#53756c]">{formatWib(o.createdAt)}</td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => openOrderDetail(o.id)}
                        className="cursor-pointer rounded-full bg-[#d6f5e9] px-3 py-1 text-[11px] font-extrabold text-[#065844]"
                      >
                        Detail
                      </button>
                    </td>
                  </tr>
                ))}
                {orders.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-[#53756c]">
                      Tidak ada transaksi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "pelanggan" && (
        <section className="mt-4 overflow-x-auto rounded-[24px] bg-white shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
          <table className="w-full text-left text-[12px]">
            <thead className="border-b border-[#dbefe8] text-[#53756c]">
              <tr>
                <th className="p-3">Nama</th>
                <th className="p-3">WhatsApp</th>
                <th className="p-3">Order Dibayar / Total</th>
                <th className="p-3">Total Belanja</th>
                <th className="p-3">Terakhir</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="border-b border-[#f2fcf8]">
                  <td className="p-3 font-bold">{c.name}</td>
                  <td className="p-3">{c.whatsapp}</td>
                  <td className="p-3">{c.paidOrders} / {c.totalOrders}</td>
                  <td className="p-3 font-bold">{formatRupiah(c.totalSpentIdr)}</td>
                  <td className="p-3 text-[#53756c]">{c.lastOrderAt ? formatWib(c.lastOrderAt) : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {tab === "review" && (
        <section className="mt-4 space-y-2">
          {reviews.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
              <div className="text-[12px]">
                <p className="m-0 font-extrabold">
                  {r.customerName} · {r.orderCode} · {"★".repeat(r.rating)}
                </p>
                <p className="m-0 text-[#53756c]">{r.comment || "(Tanpa komentar)"}</p>
              </div>
              <button
                type="button"
                onClick={() => toggleReview(r.id, !r.isVisible)}
                className={`cursor-pointer rounded-full px-3 py-1.5 text-[11px] font-extrabold ${
                  r.isVisible ? "bg-[#d6f5e9] text-[#065844]" : "bg-slate-200 text-slate-700"
                }`}
              >
                {r.isVisible ? "Tampil (Sembunyikan)" : "Tersembunyi (Tampilkan)"}
              </button>
            </div>
          ))}
          {reviews.length === 0 && (
            <div className="rounded-[20px] bg-white p-6 text-center text-[13px] text-[#53756c]">
              Belum ada review pelanggan.
            </div>
          )}
        </section>
      )}

      {tab === "markup" && settings && (
        <section className="mt-4 grid gap-4 md:grid-cols-2">
          <form onSubmit={saveSettings} className="space-y-4 rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
            <h2 className="m-0 text-[16px] font-extrabold">Pengaturan Markup Global</h2>
            <div>
              <label className="mb-1 block text-[12px] font-bold">Persentase Markup (0–500%)</label>
              <input
                type="number"
                min={0}
                max={500}
                step={1}
                value={markupInput}
                onChange={(e) => setMarkupInput(e.target.value)}
                className="min-h-11 w-full rounded-full border border-[#dbefe8] px-4 text-[14px] font-bold"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-bold">Estimasi Biaya Gateway (bps, 5 = 0.05%, 70 = 0.70%)</label>
              <input
                type="number"
                min={0}
                max={5000}
                step={1}
                value={feeBpsInput}
                onChange={(e) => setFeeBpsInput(e.target.value)}
                className="min-h-11 w-full rounded-full border border-[#dbefe8] px-4 text-[14px] font-bold"
              />
            </div>
            {!settings.feeCoverage.covered && settings.feeCoverage.warning && (
              <p className="m-0 rounded-2xl bg-[#fff1d6] p-3 text-[12px] font-bold text-[#8a5a00]">
                {settings.feeCoverage.warning}
              </p>
            )}
            <div className="space-y-2 border-t border-[#dbefe8] pt-3">
              <div className="text-[13px] font-extrabold">Alur Pengiriman Pesanan ke Kopsu</div>
              <label className="flex cursor-pointer items-start gap-2 text-[12px] font-semibold">
                <input
                  type="checkbox"
                  checked={autoDispatchToKopsu}
                  onChange={(e) => setAutoDispatchToKopsu(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Kirim otomatis ke Kopsu setelah pembayaran Midtrans{" "}
                  <span className="block text-[11px] font-normal text-[#53756c]">
                    Jika dimatikan (Mode Manual), order lunas akan berhenti di status <strong>DIBAYAR</strong> dan menunggu persetujuan admin di <code>/admin</code> sebelum dikirim ke Kopsu.
                  </span>
                </span>
              </label>
            </div>
            <div className="space-y-2 border-t border-[#dbefe8] pt-3">
              <div className="text-[13px] font-extrabold">Notifikasi Telegram &amp; WhatsApp</div>
              <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold">
                <input
                  type="checkbox"
                  checked={telegramEnabled}
                  onChange={(e) => setTelegramEnabled(e.target.checked)}
                />
                <span>
                  Aktifkan Notifikasi Telegram Admin{" "}
                  <span className="text-[#53756c]">
                    ({settings.notifications?.telegramConfigured ? "env siap" : "env belum diisi"})
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold">
                <input
                  type="checkbox"
                  checked={whatsappEnabled}
                  onChange={(e) => setWhatsappEnabled(e.target.checked)}
                />
                <span>
                  Aktifkan Status WhatsApp Pembeli{" "}
                  <span className="text-[#53756c]">
                    (provider: {settings.notifications?.whatsappProvider ?? "disabled"}
                    {settings.notifications?.whatsappConfigured ? ", siap" : ", belum lengkap"})
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold">
                <input
                  type="checkbox"
                  checked={whatsappNotifyPending}
                  onChange={(e) => setWhatsappNotifyPending(e.target.checked)}
                />
                <span>Kirim WA juga saat order baru dibuat (Menunggu Pembayaran)</span>
              </label>
            </div>
            <button
              type="submit"
              className="min-h-11 w-full cursor-pointer rounded-full bg-[#08775c] text-[14px] font-extrabold text-white"
            >
              Simpan Pengaturan
            </button>

            <div className="space-y-2 border-t border-[#dbefe8] pt-3">
              <div className="text-[12px] font-extrabold text-[#0f3b30]">Uji Kirim Notifikasi</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={notifTestBusy}
                  onClick={() => void sendTestNotification("telegram")}
                  className="min-h-9 cursor-pointer rounded-full bg-[#0f3b30] px-4 text-[12px] font-bold text-white disabled:opacity-50"
                >
                  Test Telegram Admin
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={testWaPhone}
                  onChange={(e) => setTestWaPhone(e.target.value)}
                  placeholder="0812xxxx (nomor WA uji)"
                  className="min-h-9 flex-1 rounded-full border border-[#dbefe8] px-3 text-[12px]"
                />
                <button
                  type="button"
                  disabled={notifTestBusy}
                  onClick={() => void sendTestNotification("whatsapp")}
                  className="min-h-9 cursor-pointer rounded-full bg-[#08775c] px-4 text-[12px] font-bold text-white disabled:opacity-50"
                >
                  Test WhatsApp
                </button>
              </div>
            </div>
          </form>

          <div className="rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
            <h2 className="m-0 mb-3 text-[16px] font-extrabold">Contoh Hitungan (Markup {settings.markupPercent}%)</h2>
            <p className="m-0 mb-3 text-[12px] text-[#53756c]">
              Dibulatkan ke atas ke Rp500. Perubahan markup tidak mengubah order yang sudah dibuat.
            </p>
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-[#dbefe8] text-[#53756c]">
                <tr>
                  <th className="py-2">Modal Kopsu</th>
                  <th className="py-2">Harga Jual</th>
                </tr>
              </thead>
              <tbody>
                {settings.examples.map((ex) => (
                  <tr key={ex.costIdr} className="border-b border-[#f2fcf8]">
                    <td className="py-2">{formatRupiah(ex.costIdr)}</td>
                    <td className="py-2 font-extrabold text-[#08775c]">{formatRupiah(ex.sellIdr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-[24px] bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="m-0 text-[11px] font-extrabold text-[#065844]">
                  {selectedOrder.code} {selectedOrder.kopsuOrderId ? `· ${selectedOrder.kopsuOrderId}` : ""}
                </p>
                <h2 className="m-0 text-[18px] font-extrabold">{selectedOrder.outletName}</h2>
                <p className="m-0 text-[12px] text-[#53756c]">
                  {selectedOrder.customer.name} · {selectedOrder.customer.whatsapp} · Status: <strong>{selectedOrder.status}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setSelectedOrder(null)} className="cursor-pointer p-1">
                <X size={20} />
              </button>
            </div>

            {selectedOrder.status === "MENUNGGU_BAYAR_KOPSU" && selectedOrder.kopsuPayment && (
              <div className="mt-3 rounded-2xl bg-[#fff1d6] p-3 text-[12px]">
                <p className="m-0 font-extrabold text-[#8a5a00]">Antrean: Perlu dibayar ke Kopsu</p>
                {selectedOrder.kopsuPayment.type === "qris" && selectedOrder.kopsuPayment.qr_image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={selectedOrder.kopsuPayment.qr_image} alt="QRIS Kopsu" className="mt-2 h-48 w-48 rounded-xl bg-white p-2" />
                )}
                {selectedOrder.kopsuPayment.type === "link" && selectedOrder.kopsuPayment.url && (
                  <a href={selectedOrder.kopsuPayment.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 font-extrabold text-[#065844]">
                    <ExternalLink size={14} /> Buka link bayar Kopsu
                  </a>
                )}
                {selectedOrder.kopsuPayment.type === "push" && (
                  <p className="m-0 mt-1">Tagihan push dikirim ke e-wallet terkait.</p>
                )}
              </div>
            )}

            <div className="mt-3 rounded-2xl bg-[#f2fcf8] p-3 text-[12px]">
              <p className="m-0">
                Modal: <strong>{formatRupiah(selectedOrder.actualCostIdr ?? selectedOrder.totalCostIdr)}</strong> ·
                Jual: <strong>{formatRupiah(selectedOrder.totalSellIdr)}</strong> ·
                Markup: {selectedOrder.markupPercent}%
              </p>
              {selectedOrder.idempotencyKey && (
                <p className="m-0 mt-1 text-[11px] text-[#53756c]">Idempotency-Key: {selectedOrder.idempotencyKey}</p>
              )}
              {selectedOrder.kopsuErrorMessage && (
                <p className="m-0 mt-1 font-bold text-[#b42318]">{selectedOrder.kopsuErrorMessage}</p>
              )}
            </div>

            {selectedOrder.refund && (
              <div className="mt-3 rounded-2xl border border-red-200 bg-red-50/70 p-3 text-[12px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="m-0 font-extrabold text-[#b42318]">
                    Status Refund: {selectedOrder.refund.status}
                    {selectedOrder.refund.status === "DITERIMA" && !selectedOrder.refund.bankConfirmedAt
                      ? " (menunggu konfirmasi bank)"
                      : ""}
                  </p>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#0f3b30]">
                    {selectedOrder.refund.channel || "-"}
                  </span>
                </div>
                <p className="m-0 mt-1 text-[#53756c]">
                  Nominal: <strong>{formatRupiah(selectedOrder.refund.amountIdr)}</strong> · Percobaan: {selectedOrder.refund.attempts ?? 0}
                  {selectedOrder.refund.refundKey ? ` · Key: ${selectedOrder.refund.refundKey}` : ""}
                </p>
                {selectedOrder.refund.midtransMessage && (
                  <p className="m-0 mt-1 text-[11px] text-[#0f3b30]">
                    Midtrans ({selectedOrder.refund.midtransStatusCode || "-"}): {selectedOrder.refund.midtransMessage}
                  </p>
                )}
                {selectedOrder.refund.manualReference && (
                  <p className="m-0 mt-1 text-[11px] text-[#0f3b30]">
                    Ref Manual: <strong>{selectedOrder.refund.manualReference}</strong>
                  </p>
                )}
                {selectedOrder.refund.bankConfirmedAt && (
                  <p className="m-0 mt-1 text-[11px] text-[#065844]">
                    Terkonfirmasi bank: {formatWib(selectedOrder.refund.bankConfirmedAt)} WIB
                  </p>
                )}
                {selectedOrder.refund.needsReview && (
                  <p className="m-0 mt-1 font-bold text-[#8a5a00]">
                    Terdeteksi partial_refund di luar aplikasi — perlu ditinjau manual.
                  </p>
                )}
              </div>
            )}

            {selectedOrder.refundEligibility && (
              <div className="mt-3 rounded-2xl bg-[#f8faf9] p-3 text-[12px]">
                <p className="m-0 font-bold text-[#0f3b30]">
                  Pembayaran: {selectedOrder.payment?.paymentType || "-"}
                  {selectedOrder.payment?.acquirer ? ` (${selectedOrder.payment.acquirer})` : ""} ·
                  Jalur refund: <strong>{selectedOrder.refundEligibility.channel}</strong> ·
                  Batas: {selectedOrder.refundEligibility.windowLabel}
                  {selectedOrder.refundEligibility.windowRemainingDays !== null
                    ? ` (sisa ${selectedOrder.refundEligibility.windowRemainingDays} hari)`
                    : ""}
                </p>
                {selectedOrder.refundEligibility.blockedReason && (
                  <p className="m-0 mt-1 font-bold text-[#b42318]">
                    {selectedOrder.refundEligibility.blockedReason}
                  </p>
                )}
                {selectedOrder.refundEligibility.warnings.map((w, idx) => (
                  <p key={idx} className="m-0 mt-1 text-[11px] text-[#8a5a00]">
                    ⚠ {w}
                  </p>
                ))}
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              {selectedOrder.kopsuOrderId && (
                <button type="button" disabled={refundBusy} onClick={() => runOrderAction(selectedOrder.id, "sync_kopsu")} className="cursor-pointer rounded-full bg-[#f2fcf8] px-3 py-1.5 text-[11px] font-extrabold text-[#065844] disabled:opacity-50">
                  Sinkron Kopsu
                </button>
              )}
              {(selectedOrder.status === "DIBAYAR" || selectedOrder.status === "GAGAL_KOPSU") && (
                <button type="button" disabled={refundBusy} onClick={() => runOrderAction(selectedOrder.id, "approve_and_send_kopsu")} className="cursor-pointer rounded-full bg-[#08775c] px-3 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-50">
                  {selectedOrder.status === "DIBAYAR" ? "Setujui & Kirim ke Kopsu" : "Kirim ulang ke Kopsu"}
                </button>
              )}
              {selectedOrder.status === "DIPROSES" && (
                <button type="button" disabled={refundBusy} onClick={() => runOrderAction(selectedOrder.id, "mark_ready")} className="cursor-pointer rounded-full bg-[#d6f5e9] px-3 py-1.5 text-[11px] font-extrabold text-[#065844] disabled:opacity-50">
                  Tandai Siap Diambil
                </button>
              )}
              {(selectedOrder.status === "DIPROSES" || selectedOrder.status === "SIAP_DIAMBIL") && (
                <button type="button" disabled={refundBusy} onClick={() => runOrderAction(selectedOrder.id, "mark_done")} className="cursor-pointer rounded-full bg-[#08775c] px-3 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-50">
                  Tandai Selesai
                </button>
              )}
              {selectedOrder.payment && (
                <button type="button" disabled={refundBusy} onClick={() => runOrderAction(selectedOrder.id, "refund_check")} className="cursor-pointer rounded-full bg-[#e0eeff] px-3 py-1.5 text-[11px] font-extrabold text-[#175cd3] disabled:opacity-50">
                  Cek status refund
                </button>
              )}
              {selectedOrder.refundEligibility?.canUseApi && (
                <button
                  type="button"
                  disabled={refundBusy}
                  onClick={() => setRefundMode(refundMode === "api" ? "none" : "api")}
                  className="cursor-pointer rounded-full bg-[#b42318] px-3 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-50"
                >
                  Refund Midtrans
                </button>
              )}
              {selectedOrder.refundEligibility?.allowed && (
                <button
                  type="button"
                  disabled={refundBusy}
                  onClick={() => setRefundMode(refundMode === "manual" ? "none" : "manual")}
                  className="cursor-pointer rounded-full bg-red-100 px-3 py-1.5 text-[11px] font-extrabold text-[#b42318] disabled:opacity-50"
                >
                  Catat refund manual
                </button>
              )}
            </div>

            {refundMode !== "none" && selectedOrder.refundEligibility?.allowed && (
              <div className="mt-3 space-y-2 rounded-2xl bg-red-50 p-3 text-[12px]">
                <p className="m-0 font-extrabold text-[#b42318]">
                  {refundMode === "api"
                    ? `Konfirmasi Refund Penuh Midtrans (${formatRupiah(selectedOrder.totalSellIdr)})`
                    : `Catat Refund Manual (${formatRupiah(selectedOrder.totalSellIdr)})`}
                </p>
                <input
                  type="text"
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Alasan refund (wajib)"
                  className="min-h-10 w-full rounded-full border border-red-200 bg-white px-3 text-[12px]"
                />
                {refundMode === "manual" && (
                  <input
                    type="text"
                    value={refundProof}
                    onChange={(e) => setRefundProof(e.target.value)}
                    placeholder="Nomor bukti transfer / catatan refund manual (wajib)"
                    className="min-h-10 w-full rounded-full border border-red-200 bg-white px-3 text-[12px]"
                  />
                )}
                <input
                  type="text"
                  value={refundConfirmCode}
                  onChange={(e) => setRefundConfirmCode(e.target.value)}
                  placeholder={`Ketik kode order "${selectedOrder.code}" untuk konfirmasi`}
                  className="min-h-10 w-full rounded-full border border-red-200 bg-white px-3 text-[12px]"
                />
                {selectedOrder.refundEligibility.requiresPaidKopsuConfirm && (
                  <label className="flex items-start gap-2 text-[11px] font-bold text-[#b42318]">
                    <input
                      type="checkbox"
                      checked={refundConfirmPaidKopsu}
                      onChange={(e) => setRefundConfirmPaidKopsu(e.target.checked)}
                      className="mt-0.5"
                    />
                    Saya paham order ini sudah dibayar/diproses di Kopsu dan modal Kopsu menjadi kerugian.
                  </label>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={
                      refundBusy ||
                      !refundReason.trim() ||
                      refundConfirmCode.trim() !== selectedOrder.code ||
                      (refundMode === "manual" && !refundProof.trim()) ||
                      (selectedOrder.refundEligibility.requiresPaidKopsuConfirm && !refundConfirmPaidKopsu)
                    }
                    onClick={() =>
                      refundMode === "api"
                        ? runOrderAction(selectedOrder.id, "refund", {
                            reason: refundReason,
                            confirmOrderCode: refundConfirmCode,
                            confirmPaidKopsu: refundConfirmPaidKopsu,
                          })
                        : runOrderAction(selectedOrder.id, "refund_manual", {
                            reason: refundReason,
                            manualReference: refundProof,
                            confirmOrderCode: refundConfirmCode,
                            confirmPaidKopsu: refundConfirmPaidKopsu,
                          })
                    }
                    className="cursor-pointer rounded-full bg-[#b42318] px-4 py-2 text-[12px] font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {refundBusy
                      ? "Memproses..."
                      : refundMode === "api"
                        ? "Kirim Refund ke Midtrans"
                        : "Simpan Refund Manual"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRefundMode("none")}
                    className="cursor-pointer rounded-full bg-white px-4 py-2 text-[12px] font-bold text-[#53756c]"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}

            <div className="mt-4">
              <h3 className="m-0 mb-2 text-[12px] font-extrabold text-[#065844]">Timeline Status</h3>
              <ul className="m-0 space-y-1.5 text-[11px]">
                {selectedOrder.history.map((h) => (
                  <li key={h.id} className="rounded-xl bg-[#f2fcf8] px-3 py-1.5">
                    <strong>{h.fromStatus ?? "BARU"} → {h.toStatus}</strong> ({h.actorType}) · {formatWib(h.createdAt)}
                    {h.note ? <div className="text-[#53756c]">{h.note}</div> : null}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function KpiCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[20px] bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
      <p className="m-0 text-[11px] font-bold text-[#53756c]">{label}</p>
      <p className="m-0 mt-1 text-[17px] font-extrabold text-[#0f3b30]">{value}</p>
      {sub && <p className="m-0 mt-0.5 text-[10px] text-[#53756c]">{sub}</p>}
    </div>
  );
}
