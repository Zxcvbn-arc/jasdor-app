"use client";

import React from "react";
import { RefreshCw } from "lucide-react";
import { formatWib } from "./helpers";
import { KpiCard } from "./KpiCard";
import { AdminVoucherCachePanel } from "./AdminVoucherCachePanel";
import type {
  KopsuAccount,
  KopsuAccountJob,
  KopsuAccountVoucher,
  KopsuLiveOrder,
  KopsuOverview,
  MerchantVoucherCacheItem,
} from "./types";

interface AdminKopsuTabProps {
  kopsuOverview: KopsuOverview | null;
  kopsuLoading: boolean;
  kopsuOrders: KopsuLiveOrder[];
  accountFilter: string;
  takeMerchant: string;
  takeName: string;
  takeQty: string;
  takeMaxPrice: string;
  takeBusy: boolean;
  accountJob:
    | KopsuAccountJob
    | { id: string; status: string; error?: { message?: string } | null }
    | null;
  accountVouchers: Record<string, KopsuAccountVoucher[]>;
  voucherBusyId: string;
  accountDetails: Record<string, KopsuAccount>;
  detailBusyId: string;
  voucherCaches: MerchantVoucherCacheItem[];
  voucherCacheTtlHours: number;
  voucherCacheBusyMerchant: string;
  onRefresh: () => void;
  onAccountFilterChange: (merchant: string) => void;
  onTakeMerchantChange: (merchant: string) => void;
  onTakeNameChange: (name: string) => void;
  onTakeQtyChange: (qty: string) => void;
  onTakeMaxPriceChange: (price: string) => void;
  onTakeAccountSubmit: (event: React.FormEvent) => void;
  onToggleAccountVouchers: (accountId: string) => void;
  onToggleAccountDetail: (accountId: string) => void;
  onRefreshVoucherCache: (merchantId: string) => void;
  onUpdateVoucherCache: (
    merchantId: string,
    payload: {
      useVoucherPricing?: boolean;
      adminDiscountType?: "fixed" | "percent" | null;
      adminDiscountValue?: number | null;
      adminMaxDiscountIdr?: number | null;
      adminMinOrderIdr?: number | null;
    }
  ) => void;
  onSaveVoucherTtl: (ttlHours: number) => void;
}

export function AdminKopsuTab({
  kopsuOverview,
  kopsuLoading,
  kopsuOrders,
  accountFilter,
  takeMerchant,
  takeName,
  takeQty,
  takeMaxPrice,
  takeBusy,
  accountJob,
  accountVouchers,
  voucherBusyId,
  accountDetails,
  detailBusyId,
  voucherCaches,
  voucherCacheTtlHours,
  voucherCacheBusyMerchant,
  onRefresh,
  onAccountFilterChange,
  onTakeMerchantChange,
  onTakeNameChange,
  onTakeQtyChange,
  onTakeMaxPriceChange,
  onTakeAccountSubmit,
  onToggleAccountVouchers,
  onToggleAccountDetail,
  onRefreshVoucherCache,
  onUpdateVoucherCache,
  onSaveVoucherTtl,
}: AdminKopsuTabProps) {
  const me = kopsuOverview?.me;
  const shop = kopsuOverview?.shop;
  const accounts = kopsuOverview?.accounts ?? [];
  const sub = shop?.subscription;
  const menu = me?.menu;

  return (
    <section className="mt-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="m-0 text-[16px] font-extrabold">Kopsu &amp; Akun</h2>
          <p className="m-0 mt-1 text-[12px] text-[#53756c]">
            Status langganan, kuota API, saldo KR, merchant, dan akun tersimpan.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={kopsuLoading}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#08775c] px-4 py-2 text-[12px] font-extrabold text-white disabled:opacity-50"
        >
          <RefreshCw size={14} className={kopsuLoading ? "animate-spin" : ""} /> Segarkan
        </button>
      </div>

      {!kopsuOverview && kopsuLoading && (
        <p className="rounded-2xl bg-white p-5 text-sm">Memuat data Kopsu...</p>
      )}

      {kopsuOverview && shop && me && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Status langganan"
              value={sub?.active ? "Aktif" : "Tidak aktif"}
              sub={sub?.until ? `Berlaku sampai ${formatWib(sub.until)}` : ""}
            />
            <KpiCard
              label="Sisa slot order"
              value={String(sub?.orders_remaining ?? "—")}
              sub={`${sub?.orders_pending ?? 0} order sedang diproses`}
            />
            <KpiCard
              label="Kuota menu tersisa"
              value={String(sub?.menu_remaining ?? menu?.bundle_left ?? "—")}
              sub={`Gratis hari ini: ${menu?.free_left_today ?? "—"}`}
            />
            <KpiCard
              label="Saldo / pemakaian KR"
              value={`${shop.balance ?? me.balance ?? "—"} KR`}
              sub={`Hari ini ${shop.spend_today ?? "—"} / ${shop.spend_cap ?? "—"} KR · Checkout Kopken ${shop.checkout_quota ?? "tanpa batas"}`}
            />
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
            <h3 className="m-0 mb-3 text-[14px] font-extrabold">Merchant</h3>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {(shop.merchants ?? []).map((merchant) => (
                <div key={merchant.id} className="rounded-xl bg-[#f2fcf8] p-3 text-[12px]">
                  <div className="flex justify-between gap-2">
                    <strong>{merchant.name ?? merchant.id}</strong>
                    <span
                      className={
                        merchant.open ? "font-bold text-[#08775c]" : "font-bold text-[#b42318]"
                      }
                    >
                      {merchant.open ? "Akses aktif" : "Terkunci"}
                    </span>
                  </div>
                  <p className="m-0 mt-1 text-[#53756c]">
                    {merchant.take_account
                      ? `Ambil akun: ${merchant.account_price ?? "—"} KR`
                      : "Tidak memerlukan akun"}
                    {merchant.needs_name ? " · nama wajib" : ""}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={onTakeAccountSubmit}
            className="grid gap-3 rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)] sm:grid-cols-2 lg:grid-cols-5"
          >
            <div className="sm:col-span-2 lg:col-span-5">
              <h3 className="m-0 text-[14px] font-extrabold">Ambil akun baru</h3>
              <p className="m-0 mt-1 text-[11px] text-[#53756c]">
                Permintaan dapat menggunakan saldo KR Kopsu. Pastikan merchant dan biaya sudah
                sesuai.
              </p>
            </div>
            <label className="text-[11px] font-bold">
              Merchant
              <select
                required
                value={takeMerchant}
                onChange={(e) => onTakeMerchantChange(e.target.value)}
                className="mt-1 min-h-10 w-full rounded-xl border border-[#dbefe8] px-3 text-[12px]"
              >
                <option value="">Pilih merchant</option>
                {(shop.merchants ?? [])
                  .filter((m) => m.open && m.take_account)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name ?? m.id} · {m.account_price ?? "—"} KR
                    </option>
                  ))}
              </select>
            </label>
            <label className="text-[11px] font-bold">
              Nama akun (bila diminta)
              <input
                value={takeName}
                onChange={(e) => onTakeNameChange(e.target.value)}
                maxLength={20}
                placeholder="Nama huruf saja"
                className="mt-1 min-h-10 w-full rounded-xl border border-[#dbefe8] px-3 text-[12px]"
              />
            </label>
            <label className="text-[11px] font-bold">
              Jumlah
              <input
                type="number"
                min={1}
                max={3}
                value={takeQty}
                onChange={(e) => onTakeQtyChange(e.target.value)}
                className="mt-1 min-h-10 w-full rounded-xl border border-[#dbefe8] px-3 text-[12px]"
              />
            </label>
            <label className="text-[11px] font-bold">
              Batas harga (KR, opsional)
              <input
                type="number"
                min={0.01}
                step="any"
                value={takeMaxPrice}
                onChange={(e) => onTakeMaxPriceChange(e.target.value)}
                placeholder="Tanpa batas"
                className="mt-1 min-h-10 w-full rounded-xl border border-[#dbefe8] px-3 text-[12px]"
              />
            </label>
            <button
              disabled={takeBusy || !takeMerchant}
              className="self-end rounded-xl bg-[#08775c] px-4 py-2.5 text-[12px] font-extrabold text-white disabled:opacity-50"
            >
              {takeBusy ? "Memproses..." : "Ambil akun"}
            </button>
          </form>

          {accountJob && (
            <div className="rounded-2xl bg-[#fff1d6] p-3 text-[12px]">
              <strong>
                Job akun {accountJob.id}: {accountJob.status}
              </strong>
              {accountJob.status === "in_doubt" ? (
                <p className="m-0 mt-1">
                  Hasil belum pasti. Jangan kirim ulang; periksa akun Kopsu sebelum mencoba lagi.
                </p>
              ) : (
                <p className="m-0 mt-1">
                  {accountJob.error?.message ??
                    (accountJob.status === "done"
                      ? "Akun berhasil diambil."
                      : "Pengecekan otomatis berlangsung tiap 5 detik.")}
                </p>
              )}
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
            <h3 className="m-0 mb-3 text-[14px] font-extrabold">
              Akun tersimpan ({accounts.length})
            </h3>
            <label className="mb-3 block text-[11px] font-bold">
              Filter merchant
              <select
                value={accountFilter}
                onChange={(e) => onAccountFilterChange(e.target.value)}
                className="ml-2 rounded-xl border border-[#dbefe8] px-3 py-2"
              >
                <option value="">Semua merchant</option>
                {(shop.merchants ?? []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name ?? m.id}
                  </option>
                ))}
              </select>
            </label>
            {accounts.length ? (
              <table className="w-full min-w-[700px] text-left text-[12px]">
                <thead>
                  <tr className="text-[#53756c]">
                    <th className="p-2">Merchant</th>
                    <th className="p-2">Nama</th>
                    <th className="p-2">Diambil</th>
                    <th className="p-2">Status</th>
                    <th className="p-2">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((account) => {
                    const detail = accountDetails[account.id];
                    const vouchers = accountVouchers[account.id];
                    return (
                      <React.Fragment key={account.id}>
                        <tr className="border-t border-[#e6f2ed]">
                          <td className="p-2 font-bold uppercase">{account.merchant}</td>
                          <td className="p-2">{account.name || "—"}</td>
                          <td className="p-2">
                            {account.taken_at ? formatWib(account.taken_at) : "—"}
                          </td>
                          <td className="p-2">
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                account.busy
                                  ? "bg-[#fff1d6] text-[#8a5a00]"
                                  : "bg-[#d6f5e9] text-[#065844]"
                              }`}
                            >
                              {account.busy ? "Sedang dipakai" : "Tersedia"}
                            </span>
                          </td>
                          <td className="p-2">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={detailBusyId === account.id}
                                onClick={() => onToggleAccountDetail(account.id)}
                                className="cursor-pointer rounded-full bg-[#e0eeff] px-3 py-1.5 text-[11px] font-extrabold text-[#175cd3] disabled:opacity-50"
                              >
                                {detailBusyId === account.id
                                  ? "Memuat..."
                                  : detail
                                    ? "Tutup Detail"
                                    : "Detail"}
                              </button>
                              <button
                                type="button"
                                disabled={voucherBusyId === account.id}
                                onClick={() => onToggleAccountVouchers(account.id)}
                                className="cursor-pointer rounded-full bg-[#eaf7f1] px-3 py-1.5 text-[11px] font-extrabold text-[#065844] disabled:opacity-50"
                              >
                                {voucherBusyId === account.id
                                  ? "Memuat..."
                                  : vouchers
                                    ? "Tutup Voucher"
                                    : `Lihat voucher (${account.vouchers_available ?? "?"})`}
                              </button>
                            </div>
                          </td>
                        </tr>
                        {detail && (
                          <tr className="bg-[#f8fbff]">
                            <td colSpan={5} className="px-3 py-3">
                              <div className="rounded-xl border border-[#d6e6ff] bg-white p-3">
                                <div className="grid gap-2 text-[12px] sm:grid-cols-2 lg:grid-cols-4">
                                  <div>
                                    <span className="block text-[10px] font-bold uppercase text-[#53756c]">
                                      Nama Akun
                                    </span>
                                    <strong className="text-[#0f3b30]">
                                      {detail.name || "—"}
                                    </strong>
                                  </div>
                                  <div>
                                    <span className="block text-[10px] font-bold uppercase text-[#53756c]">
                                      Merchant
                                    </span>
                                    <strong className="uppercase text-[#0f3b30]">
                                      {detail.merchant}
                                    </strong>
                                  </div>
                                  <div>
                                    <span className="block text-[10px] font-bold uppercase text-[#53756c]">
                                      Diambil Pada
                                    </span>
                                    <strong className="text-[#0f3b30]">
                                      {detail.taken_at ? `${formatWib(detail.taken_at)} WIB` : "—"}
                                    </strong>
                                  </div>
                                  <div>
                                    <span className="block text-[10px] font-bold uppercase text-[#53756c]">
                                      Status &amp; Voucher
                                    </span>
                                    <strong className="text-[#0f3b30]">
                                      {detail.busy ? "Sedang dipakai" : "Tersedia"} ·{" "}
                                      {detail.vouchers_available ?? detail.vouchers?.length ?? 0}{" "}
                                      voucher
                                    </strong>
                                  </div>
                                </div>
                                <div className="mt-2 border-t border-[#eef5f2] pt-2">
                                  <span className="block text-[10px] font-bold uppercase text-[#53756c]">
                                    ID Akun
                                  </span>
                                  <code className="break-all text-[11px] text-[#065844]">
                                    {detail.id}
                                  </code>
                                </div>
                                {detail.vouchers && detail.vouchers.length > 0 && (
                                  <div className="mt-2 border-t border-[#eef5f2] pt-2">
                                    <span className="mb-1.5 block text-[10px] font-bold uppercase text-[#53756c]">
                                      Daftar Voucher Tercatat ({detail.vouchers.length})
                                    </span>
                                    <div className="space-y-1">
                                      {detail.vouchers.map((v, idx) => (
                                        <div
                                          key={`${v.name}-${idx}`}
                                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#f2fcf8] px-3 py-1.5 text-[11px]"
                                        >
                                          <strong className="text-[#0f3b30]">{v.name}</strong>
                                          <span className="text-[#53756c]">
                                            {v.valid_until
                                              ? `Berlaku s/d ${formatWib(v.valid_until)} WIB`
                                              : "Masa berlaku tidak diketahui"}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                        {vouchers && (
                          <tr className="bg-[#f7fcfa]">
                            <td colSpan={5} className="px-3 pb-3 pt-1">
                              <div className="space-y-1">
                                {vouchers.length ? (
                                  vouchers.map((voucher, index) => (
                                    <div
                                      key={voucher.id ?? index}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2"
                                    >
                                      <div className="flex items-center gap-2">
                                        <strong>{voucher.name || "Voucher"}</strong>
                                        <span
                                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                            voucher.usable
                                              ? "bg-[#d6f5e9] text-[#065844]"
                                              : "bg-slate-200 text-slate-700"
                                          }`}
                                        >
                                          {voucher.usable ? "Bisa dipakai" : "Tidak aktif"}
                                        </span>
                                      </div>
                                      <span className="text-[#53756c]">
                                        {voucher.valid_until
                                          ? `Berlaku sampai ${formatWib(voucher.valid_until)} WIB`
                                          : "Masa berlaku tidak tersedia"}
                                      </span>
                                    </div>
                                  ))
                                ) : (
                                  <span className="text-[#53756c]">
                                    Tidak ada voucher tersedia.
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="m-0 text-[12px] text-[#53756c]">Belum ada akun.</p>
            )}
          </div>

          <div className="overflow-x-auto rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
            <h3 className="m-0 mb-3 text-[14px] font-extrabold">Order Kopsu live</h3>
            {kopsuOrders.length ? (
              <table className="w-full min-w-[600px] text-left text-[12px]">
                <thead>
                  <tr>
                    <th className="p-2">ID</th>
                    <th className="p-2">Merchant</th>
                    <th className="p-2">Status</th>
                    <th className="p-2">Dibuat</th>
                  </tr>
                </thead>
                <tbody>
                  {kopsuOrders.map((order) => (
                    <tr key={order.id} className="border-t border-[#e6f2ed]">
                      <td className="p-2">{order.id}</td>
                      <td className="p-2">{order.merchant ?? "—"}</td>
                      <td className="p-2">{order.status}</td>
                      <td className="p-2">
                        {order.created_at ? formatWib(order.created_at) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="m-0 text-[12px] text-[#53756c]">Belum ada order Kopsu.</p>
            )}
          </div>

          <AdminVoucherCachePanel
            caches={voucherCaches}
            ttlHours={voucherCacheTtlHours}
            busyMerchant={voucherCacheBusyMerchant}
            onRefreshMerchant={onRefreshVoucherCache}
            onUpdateMerchant={onUpdateVoucherCache}
            onSaveTtl={onSaveVoucherTtl}
          />
        </>
      )}
    </section>
  );
}
