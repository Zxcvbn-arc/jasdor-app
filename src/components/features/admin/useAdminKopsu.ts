"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { readCsrfCookie } from "./helpers";
import type {
  KopsuAccount,
  KopsuAccountJob,
  KopsuAccountVoucher,
  KopsuLiveOrder,
  KopsuOverview,
  MerchantVoucherCacheItem,
  NoticeState,
} from "./types";

export function useAdminKopsu(onNotice: (notice: NoticeState) => void) {
  const router = useRouter();
  const [kopsuOverview, setKopsuOverview] = useState<KopsuOverview | null>(null);
  const [kopsuLoading, setKopsuLoading] = useState(false);
  const [kopsuOrders, setKopsuOrders] = useState<KopsuLiveOrder[]>([]);
  const [accountFilter, setAccountFilter] = useState("");
  const [takeMerchant, setTakeMerchant] = useState("");
  const [takeName, setTakeName] = useState("");
  const [takeQty, setTakeQty] = useState("1");
  const [takeMaxPrice, setTakeMaxPrice] = useState("");
  const [takeBusy, setTakeBusy] = useState(false);
  const [accountJob, setAccountJob] = useState<(KopsuAccountJob | { id: string; status: string; error?: { message?: string } | null }) | null>(null);
  const [accountVouchers, setAccountVouchers] = useState<Record<string, KopsuAccountVoucher[]>>({});
  const [voucherBusyId, setVoucherBusyId] = useState("");
  const [accountDetails, setAccountDetails] = useState<Record<string, KopsuAccount>>({});
  const [detailBusyId, setDetailBusyId] = useState("");
  const [voucherCaches, setVoucherCaches] = useState<MerchantVoucherCacheItem[]>([]);
  const [voucherCacheTtlHours, setVoucherCacheTtlHours] = useState(4);
  const [voucherCacheBusyMerchant, setVoucherCacheBusyMerchant] = useState("");

  const loadKopsuOverview = useCallback(async () => {
    setKopsuLoading(true);
    try {
      const qs = accountFilter ? `&merchant=${encodeURIComponent(accountFilter)}` : "";
      const [meRes, shopRes, accountsRes, ordersRes, voucherCacheRes] = await Promise.all([
        fetch("/api/admin/kopsu/me", { cache: "no-store" }),
        fetch("/api/shop", { cache: "no-store" }),
        fetch(`/api/shop/accounts?limit=100${qs}`, { cache: "no-store" }),
        fetch("/api/shop/orders?limit=20", { cache: "no-store" }),
        fetch("/api/admin/kopsu/voucher-cache", { cache: "no-store" }),
      ]);
      if ([meRes, shopRes, accountsRes, ordersRes, voucherCacheRes].some((res) => res.status === 401)) {
        router.replace("/admin/login");
        return;
      }
      if (![meRes, shopRes, accountsRes, ordersRes].every((res) => res.ok)) {
        throw new Error("Data Kopsu gagal dimuat.");
      }
      const [me, shop, accounts, orderData, cacheData] = await Promise.all([
        meRes.json(),
        shopRes.json(),
        accountsRes.json(),
        ordersRes.json(),
        voucherCacheRes.ok ? voucherCacheRes.json() : Promise.resolve(null),
      ]);
      setKopsuOverview({ me, shop, accounts: accounts.accounts ?? [] });
      setKopsuOrders(orderData.orders ?? []);
      if (cacheData) {
        setVoucherCaches(cacheData.caches ?? []);
        if (typeof cacheData.ttlHours === "number") setVoucherCacheTtlHours(cacheData.ttlHours);
      }
    } catch (error) {
      onNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Data Kopsu gagal dimuat.",
      });
    } finally {
      setKopsuLoading(false);
    }
  }, [router, accountFilter, onNotice]);

  const takeKopsuAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!takeMerchant || takeBusy) return;
    if (!window.confirm(`Kopsu dapat memotong KR untuk mengambil akun ${takeMerchant}. Lanjutkan?`)) return;
    setTakeBusy(true);
    try {
      const body: Record<string, unknown> = { merchant: takeMerchant, qty: Number(takeQty) };
      if (takeName.trim()) body.name = takeName.trim();
      if (takeMaxPrice.trim()) body.max_price = Number(takeMaxPrice);
      const idempotencyKey = `admin-take-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
      const res = await fetch("/api/shop/accounts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": readCsrfCookie(),
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error?.message || "Gagal mengambil akun.");
      if (typeof data?.id === "string" && data.id.startsWith("job_")) {
        setAccountJob(data);
        for (let attempt = 0; attempt < 12; attempt += 1) {
          await new Promise((resolve) => setTimeout(resolve, 5000));
          const jobRes = await fetch(`/api/shop/account-jobs/${encodeURIComponent(data.id)}`, {
            cache: "no-store",
          });
          const job = await jobRes.json().catch(() => ({}));
          setAccountJob(job);
          if (!jobRes.ok || ["done", "failed", "in_doubt"].includes(job.status)) break;
        }
        onNotice({
          tone: "success",
          text: "Status pembelian akun diperbarui; periksa hasil job di bawah.",
        });
      } else {
        onNotice({ tone: "success", text: "Akun berhasil diambil." });
      }
      setTakeName("");
      await loadKopsuOverview();
    } catch (error) {
      onNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Gagal mengambil akun.",
      });
    } finally {
      setTakeBusy(false);
    }
  };

  const toggleAccountVouchers = async (accountId: string) => {
    if (accountVouchers[accountId]) {
      setAccountVouchers((current) => {
        const next = { ...current };
        delete next[accountId];
        return next;
      });
      return;
    }
    setVoucherBusyId(accountId);
    try {
      const res = await fetch(`/api/shop/accounts/${encodeURIComponent(accountId)}/vouchers`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || "Voucher gagal dimuat.");
      setAccountVouchers((current) => ({ ...current, [accountId]: data.vouchers ?? [] }));
    } catch (error) {
      onNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Voucher gagal dimuat.",
      });
    } finally {
      setVoucherBusyId("");
    }
  };

  const toggleAccountDetail = async (accountId: string) => {
    if (accountDetails[accountId]) {
      setAccountDetails((current) => {
        const next = { ...current };
        delete next[accountId];
        return next;
      });
      return;
    }
    setDetailBusyId(accountId);
    try {
      const res = await fetch(`/api/shop/accounts/${encodeURIComponent(accountId)}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setAccountDetails((current) => ({ ...current, [accountId]: data as KopsuAccount }));
      } else {
        onNotice({
          tone: "error",
          text: data?.error?.message || "Detail akun gagal dimuat.",
        });
      }
    } catch (error) {
      onNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Detail akun gagal dimuat.",
      });
    } finally {
      setDetailBusyId("");
    }
  };

  const refreshVoucherCache = async (merchantId: string) => {
    setVoucherCacheBusyMerchant(merchantId);
    try {
      const res = await fetch(
        `/api/admin/kopsu/voucher-cache/${encodeURIComponent(merchantId)}/refresh`,
        {
          method: "POST",
          headers: { "x-csrf-token": readCsrfCookie() },
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error?.message || "Gagal refresh cache voucher.");
      setVoucherCaches((prev) =>
        prev.map((item) => (item.merchantId === merchantId ? data.cache : item))
      );
      onNotice({ tone: "success", text: `Cache voucher ${merchantId} diperbarui.` });
    } catch (error) {
      onNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Gagal refresh cache voucher.",
      });
    } finally {
      setVoucherCacheBusyMerchant("");
    }
  };

  const updateVoucherCache = async (
    merchantId: string,
    payload: {
      useVoucherPricing?: boolean;
      adminDiscountType?: "fixed" | "percent" | null;
      adminDiscountValue?: number | null;
      adminMaxDiscountIdr?: number | null;
      adminMinOrderIdr?: number | null;
    }
  ) => {
    setVoucherCacheBusyMerchant(merchantId);
    try {
      const res = await fetch(`/api/admin/kopsu/voucher-cache/${encodeURIComponent(merchantId)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": readCsrfCookie(),
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error?.message || "Gagal menyimpan aturan voucher.");
      setVoucherCaches((prev) =>
        prev.map((item) => (item.merchantId === merchantId ? data.cache : item))
      );
      onNotice({ tone: "success", text: `Aturan voucher ${merchantId} disimpan.` });
    } catch (error) {
      onNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Gagal menyimpan aturan voucher.",
      });
    } finally {
      setVoucherCacheBusyMerchant("");
    }
  };

  const updateVoucherTtl = async (ttlHours: number) => {
    setVoucherCacheBusyMerchant("__ttl__");
    try {
      const res = await fetch("/api/admin/kopsu/voucher-cache/kopken", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": readCsrfCookie(),
        },
        body: JSON.stringify({ ttlHours }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error?.message || "Gagal menyimpan TTL cache.");
      setVoucherCacheTtlHours(ttlHours);
      onNotice({ tone: "success", text: `TTL cache voucher diatur ke ${ttlHours} jam.` });
    } catch (error) {
      onNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Gagal menyimpan TTL cache.",
      });
    } finally {
      setVoucherCacheBusyMerchant("");
    }
  };

  return {
    kopsuOverview,
    kopsuLoading,
    kopsuOrders,
    accountFilter,
    setAccountFilter,
    takeMerchant,
    setTakeMerchant,
    takeName,
    setTakeName,
    takeQty,
    setTakeQty,
    takeMaxPrice,
    setTakeMaxPrice,
    takeBusy,
    accountJob,
    accountVouchers,
    voucherBusyId,
    accountDetails,
    detailBusyId,
    loadKopsuOverview,
    takeKopsuAccount,
    toggleAccountVouchers,
    toggleAccountDetail,
    voucherCaches,
    voucherCacheTtlHours,
    voucherCacheBusyMerchant,
    refreshVoucherCache,
    updateVoucherCache,
    updateVoucherTtl,
  };
}
