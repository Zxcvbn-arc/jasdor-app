"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, X } from "lucide-react";
import { AdminCustomersTab } from "./AdminCustomersTab";
import { AdminKopsuTab } from "./AdminKopsuTab";
import { AdminOrderDetailModal } from "./AdminOrderDetailModal";
import { AdminReviewsTab } from "./AdminReviewsTab";
import { AdminSettingsTab } from "./AdminSettingsTab";
import { AdminSummaryTab } from "./AdminSummaryTab";
import { AdminTransactionsTab } from "./AdminTransactionsTab";
import { formatOrderActionNotice, readCsrfCookie } from "./helpers";
import type {
  AdminOrderDetail,
  AdminOrderRow,
  AdminTab,
  CustomerRow,
  DashboardData,
  KopsuReceiptInfo,
  NoticeState,
  ReviewRow,
  SettingsData,
} from "./types";
import { useAdminKopsu } from "./useAdminKopsu";

const TABS: Array<[AdminTab, string]> = [
  ["ringkasan", "Ringkasan"],
  ["transaksi", "Transaksi"],
  ["pelanggan", "Pelanggan"],
  ["review", "Review"],
  ["markup", "Markup"],
  ["kopsu", "Kopsu & Akun"],
];

export function AdminDashboard({
  adminName,
  adminEmail,
}: {
  adminName: string;
  adminEmail: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>("ringkasan");
  const [days, setDays] = useState<1 | 7 | 30>(7);
  const [statusFilter, setStatusFilter] = useState("");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderDetail | null>(null);
  const [receiptInfo, setReceiptInfo] = useState<KopsuReceiptInfo | null>(null);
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

  const kopsu = useAdminKopsu(setNotice);
  const { loadKopsuOverview } = kopsu;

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
    if (res.ok) setOrders((await res.json()).orders ?? []);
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
    if (!res.ok) return;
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
      if (tab === "kopsu") void loadKopsuOverview();
    }, 0);
    return () => clearTimeout(t);
  }, [tab, loadOrders, loadCustomers, loadReviews, loadSettings, loadKopsuOverview]);

  const openOrderDetail = async (id: string) => {
    const res = await fetch(`/api/admin/orders/${id}`, { cache: "no-store" });
    if (!res.ok) return;
    setSelectedOrder(await res.json());
    setReceiptInfo(null);
    setRefundMode("none");
    setRefundReason("");
    setRefundProof("");
    setRefundConfirmCode("");
    setRefundConfirmPaidKopsu(false);
  };

  const runOrderAction = async (id: string, action: string, extra?: Record<string, unknown>) => {
    if (refundBusy) return;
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
        setNotice({ tone: "error", text: errMsg || `Aksi "${action}" gagal.` });
        return;
      }
      const orderCode = selectedOrder && selectedOrder.id === id ? selectedOrder.code : `#${id}`;
      setNotice(formatOrderActionNotice(orderCode, action, data));
      await Promise.all([openOrderDetail(id), loadOrders(), loadDashboard()]);
    } finally {
      setRefundBusy(false);
    }
  };

  const cancelKopsuOrder = async () => {
    const id = selectedOrder?.kopsuOrderId;
    if (!id || !window.confirm(`Batalkan order Kopsu ${id}?`)) return;
    const response = await fetch(`/api/shop/orders/${encodeURIComponent(id)}/cancel`, {
      method: "POST",
      headers: { "x-csrf-token": readCsrfCookie() },
    });
    const data = await response.json().catch(() => ({}));
    setNotice({
      tone: response.ok ? "success" : "error",
      text: response.ok
        ? "Order Kopsu dibatalkan."
        : data?.error?.message || "Pembatalan order gagal.",
    });
  };

  const showKopsuReceipt = async () => {
    const id = selectedOrder?.kopsuOrderId;
    if (!id) return;
    const response = await fetch(`/api/shop/orders/${encodeURIComponent(id)}/receipt`, {
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      setReceiptInfo((data.receipt ?? data) as KopsuReceiptInfo);
    } else {
      setNotice({ tone: "error", text: data?.error?.message || "Struk belum tersedia." });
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
      setNotice({
        tone: "success",
        text: isVisible
          ? "Review ditampilkan kembali di storefront."
          : "Review disembunyikan dari storefront.",
      });
      void loadReviews();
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
      setNotice({ tone: "error", text: data?.error?.message || "Gagal menyimpan pengaturan." });
      return;
    }
    setSettings(data as SettingsData);
    setNotice({
      tone: "success",
      text: `Pengaturan disimpan: markup ${data.markupPercent}%, biaya gateway ${data.qrisFeeBps} bps, mode ${data.autoDispatchToKopsu ? "Otomatis" : "Manual"}.`,
    });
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
      setNotice({
        tone: res.ok ? "success" : "error",
        text: res.ok
          ? `Test notifikasi ${channel} berhasil dikirim.`
          : data?.error?.message || `Gagal mengirim test ${channel}.`,
      });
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
        {TABS.map(([key, label]) => (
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
            notice.tone === "error"
              ? "bg-red-100 text-[#b42318]"
              : notice.tone === "warning"
                ? "bg-[#fff1d6] text-[#8a5a00]"
                : "bg-[#d6f5e9] text-[#065844]"
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {tab === "ringkasan" && dashboard && (
        <AdminSummaryTab
          dashboard={dashboard}
          days={days}
          onChangeDays={setDays}
          onRefresh={() => void loadDashboard()}
          onQuickFilterOrders={(status) => {
            setStatusFilter(status);
            setTab("transaksi");
          }}
        />
      )}

      {tab === "transaksi" && (
        <AdminTransactionsTab
          orders={orders}
          query={query}
          statusFilter={statusFilter}
          onQueryChange={setQuery}
          onStatusFilterChange={setStatusFilter}
          onApply={() => void loadOrders()}
          onSelectOrder={(id) => void openOrderDetail(id)}
        />
      )}

      {tab === "pelanggan" && <AdminCustomersTab customers={customers} />}

      {tab === "review" && (
        <AdminReviewsTab reviews={reviews} onToggleReview={(id, v) => void toggleReview(id, v)} />
      )}

      {tab === "markup" && settings && (
        <AdminSettingsTab
          settings={settings}
          markupInput={markupInput}
          feeBpsInput={feeBpsInput}
          autoDispatchToKopsu={autoDispatchToKopsu}
          telegramEnabled={telegramEnabled}
          whatsappEnabled={whatsappEnabled}
          whatsappNotifyPending={whatsappNotifyPending}
          testWaPhone={testWaPhone}
          notifTestBusy={notifTestBusy}
          onMarkupChange={setMarkupInput}
          onFeeBpsChange={setFeeBpsInput}
          onAutoDispatchChange={setAutoDispatchToKopsu}
          onTelegramChange={setTelegramEnabled}
          onWhatsappChange={setWhatsappEnabled}
          onWhatsappNotifyPendingChange={setWhatsappNotifyPending}
          onTestWaPhoneChange={setTestWaPhone}
          onSaveSettings={(e) => void saveSettings(e)}
          onSendTestNotification={(ch) => void sendTestNotification(ch)}
        />
      )}

      {tab === "kopsu" && (
        <AdminKopsuTab
          kopsuOverview={kopsu.kopsuOverview}
          kopsuLoading={kopsu.kopsuLoading}
          kopsuOrders={kopsu.kopsuOrders}
          accountFilter={kopsu.accountFilter}
          takeMerchant={kopsu.takeMerchant}
          takeName={kopsu.takeName}
          takeQty={kopsu.takeQty}
          takeMaxPrice={kopsu.takeMaxPrice}
          takeBusy={kopsu.takeBusy}
          accountJob={kopsu.accountJob}
          accountVouchers={kopsu.accountVouchers}
          voucherBusyId={kopsu.voucherBusyId}
          accountDetails={kopsu.accountDetails}
          detailBusyId={kopsu.detailBusyId}
          voucherCaches={kopsu.voucherCaches}
          voucherCacheTtlHours={kopsu.voucherCacheTtlHours}
          voucherCacheBusyMerchant={kopsu.voucherCacheBusyMerchant}
          onRefresh={() => void kopsu.loadKopsuOverview()}
          onAccountFilterChange={kopsu.setAccountFilter}
          onTakeMerchantChange={kopsu.setTakeMerchant}
          onTakeNameChange={kopsu.setTakeName}
          onTakeQtyChange={kopsu.setTakeQty}
          onTakeMaxPriceChange={kopsu.setTakeMaxPrice}
          onTakeAccountSubmit={(e) => void kopsu.takeKopsuAccount(e)}
          onToggleAccountVouchers={(id) => void kopsu.toggleAccountVouchers(id)}
          onToggleAccountDetail={(id) => void kopsu.toggleAccountDetail(id)}
          onRefreshVoucherCache={(m) => void kopsu.refreshVoucherCache(m)}
          onUpdateVoucherCache={(m, p) => void kopsu.updateVoucherCache(m, p)}
          onSaveVoucherTtl={(ttl) => void kopsu.updateVoucherTtl(ttl)}
        />
      )}

      {selectedOrder && (
        <AdminOrderDetailModal
          order={selectedOrder}
          receiptInfo={receiptInfo}
          refundBusy={refundBusy}
          refundMode={refundMode}
          refundReason={refundReason}
          refundProof={refundProof}
          refundConfirmCode={refundConfirmCode}
          refundConfirmPaidKopsu={refundConfirmPaidKopsu}
          onClose={() => setSelectedOrder(null)}
          onRunOrderAction={(id, action, extra) => void runOrderAction(id, action, extra)}
          onShowKopsuReceipt={() => void showKopsuReceipt()}
          onCancelKopsuOrder={() => void cancelKopsuOrder()}
          onRefundModeChange={setRefundMode}
          onRefundReasonChange={setRefundReason}
          onRefundProofChange={setRefundProof}
          onRefundConfirmCodeChange={setRefundConfirmCode}
          onRefundConfirmPaidKopsuChange={setRefundConfirmPaidKopsu}
        />
      )}
    </main>
  );
}
