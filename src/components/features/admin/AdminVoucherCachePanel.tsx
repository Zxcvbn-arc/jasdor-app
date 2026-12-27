"use client";

import React, { useState } from "react";
import { RefreshCw } from "lucide-react";
import { formatWib } from "./helpers";
import type { MerchantVoucherCacheItem } from "./types";

interface AdminVoucherCachePanelProps {
  caches: MerchantVoucherCacheItem[];
  ttlHours: number;
  busyMerchant: string;
  onRefreshMerchant: (merchantId: string) => void;
  onSaveTtl: (ttlHours: number) => void;
  onUpdateMerchant: (
    merchantId: string,
    payload: {
      useVoucherPricing?: boolean;
      adminDiscountType?: "fixed" | "percent" | null;
      adminDiscountValue?: number | null;
      adminMaxDiscountIdr?: number | null;
      adminMinOrderIdr?: number | null;
    }
  ) => void;
}

export function AdminVoucherCachePanel({
  caches,
  ttlHours,
  busyMerchant,
  onRefreshMerchant,
  onSaveTtl,
  onUpdateMerchant,
}: AdminVoucherCachePanelProps) {
  const [ttlInput, setTtlInput] = useState(String(ttlHours));
  const [editingMerchant, setEditingMerchant] = useState<string | null>(null);
  const [discountType, setDiscountType] = useState<string>("");
  const [discountValue, setDiscountValue] = useState<string>("");
  const [maxDiscount, setMaxDiscount] = useState<string>("");
  const [minOrder, setMinOrder] = useState<string>("");

  const startEdit = (item: MerchantVoucherCacheItem) => {
    setEditingMerchant(item.merchantId);
    setDiscountType(item.adminDiscountType ?? "");
    setDiscountValue(item.adminDiscountValue ? String(item.adminDiscountValue) : "");
    setMaxDiscount(item.adminMaxDiscountIdr ? String(item.adminMaxDiscountIdr) : "");
    setMinOrder(item.adminMinOrderIdr ? String(item.adminMinOrderIdr) : "");
  };

  const handleSaveOverride = (merchantId: string) => {
    onUpdateMerchant(merchantId, {
      adminDiscountType:
        discountType === "fixed" || discountType === "percent" ? discountType : null,
      adminDiscountValue: discountValue.trim() ? Number(discountValue) : null,
      adminMaxDiscountIdr: maxDiscount.trim() ? Number(maxDiscount) : null,
      adminMinOrderIdr: minOrder.trim() ? Number(minOrder) : null,
    });
    setEditingMerchant(null);
  };

  return (
    <div className="overflow-x-auto rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="m-0 text-[14px] font-extrabold">Cache Diskon Voucher per Merchant</h3>
          <p className="m-0 mt-1 text-[11px] text-[#53756c]">
            Estimasi diskon katalog ditarik berkala dari Kopsu dan dicek ulang via /shop/quote saat
            checkout.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-bold">
          <label className="flex items-center gap-1.5">
            TTL (jam)
            <input
              type="number"
              min={1}
              max={24}
              value={ttlInput}
              onChange={(e) => setTtlInput(e.target.value)}
              className="w-16 rounded-lg border border-[#dbefe8] px-2 py-1 text-[12px]"
            />
          </label>
          <button
            type="button"
            disabled={busyMerchant === "__ttl__"}
            onClick={() => onSaveTtl(Number(ttlInput))}
            className="cursor-pointer rounded-lg bg-[#08775c] px-3 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-50"
          >
            Simpan TTL
          </button>
        </div>
      </div>

      <table className="w-full min-w-[780px] text-left text-[12px]">
        <thead>
          <tr className="text-[#53756c]">
            <th className="p-2">Merchant</th>
            <th className="p-2">Voucher / Sumber</th>
            <th className="p-2">Estimasi Diskon</th>
            <th className="p-2">Fetch / Expire</th>
            <th className="p-2">Harga Promo</th>
            <th className="p-2">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {caches.map((c) => {
            const isBusy = busyMerchant === c.merchantId;
            const activeType = c.adminDiscountType || c.discountType;
            const activeVal = c.adminDiscountValue ?? c.discountValue;
            const activeMax = c.adminMaxDiscountIdr ?? c.maxDiscountIdr;
            const activeMin = c.adminMinOrderIdr ?? c.minOrderIdr;
            return (
              <React.Fragment key={c.merchantId}>
                <tr className="border-t border-[#e6f2ed]">
                  <td className="p-2 font-bold uppercase">{c.merchantId}</td>
                  <td className="p-2">
                    <div className="font-semibold text-[#0f3b30]">
                      {c.voucherName || (c.usable ? "Aktif" : "Tidak ada")}
                    </div>
                    <div className="text-[10px] text-[#53756c]">
                      Sumber: {c.source}
                      {c.lastError ? ` · Error: ${c.lastError}` : ""}
                    </div>
                  </td>
                  <td className="p-2">
                    {activeType && activeVal ? (
                      <span>
                        {activeType === "percent" ? `${activeVal}%` : `Rp${activeVal.toLocaleString("id-ID")}`}
                        {activeMax ? ` (maks Rp${activeMax.toLocaleString("id-ID")})` : ""}
                        {activeMin ? ` · min Rp${activeMin.toLocaleString("id-ID")}` : ""}
                      </span>
                    ) : (
                      <span className="text-[#53756c]">Harga penuh (0)</span>
                    )}
                  </td>
                  <td className="p-2 text-[11px] text-[#53756c]">
                    <div>Fetch: {formatWib(c.fetchedAt)}</div>
                    <div>Exp: {formatWib(c.expiresAt)}</div>
                  </td>
                  <td className="p-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        onUpdateMerchant(c.merchantId, {
                          useVoucherPricing: !c.useVoucherPricing,
                        })
                      }
                      className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        c.useVoucherPricing
                          ? "bg-[#d6f5e9] text-[#065844]"
                          : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {c.useVoucherPricing ? "Aktif" : "Nonaktif"}
                    </button>
                  </td>
                  <td className="p-2">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onRefreshMerchant(c.merchantId)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#eaf7f1] px-2.5 py-1 text-[11px] font-extrabold text-[#065844] disabled:opacity-50"
                      >
                        <RefreshCw size={11} className={isBusy ? "animate-spin" : ""} /> Refresh
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          editingMerchant === c.merchantId
                            ? setEditingMerchant(null)
                            : startEdit(c)
                        }
                        className="cursor-pointer rounded-full bg-[#e0eeff] px-2.5 py-1 text-[11px] font-extrabold text-[#175cd3]"
                      >
                        {editingMerchant === c.merchantId ? "Tutup" : "Override"}
                      </button>
                    </div>
                  </td>
                </tr>
                {editingMerchant === c.merchantId && (
                  <tr className="bg-[#f8fbff]">
                    <td colSpan={6} className="p-3">
                      <div className="grid gap-2 sm:grid-cols-5">
                        <select
                          value={discountType}
                          onChange={(e) => setDiscountType(e.target.value)}
                          className="rounded-lg border border-[#dbefe8] px-2 py-1.5 text-[12px]"
                        >
                          <option value="">Tanpa override</option>
                          <option value="fixed">Nominal (Rp)</option>
                          <option value="percent">Persen (%)</option>
                        </select>
                        <input
                          type="number"
                          min={1}
                          placeholder="Nilai diskon"
                          value={discountValue}
                          onChange={(e) => setDiscountValue(e.target.value)}
                          className="rounded-lg border border-[#dbefe8] px-2 py-1.5 text-[12px]"
                        />
                        <input
                          type="number"
                          min={1}
                          placeholder="Maks diskon (Rp)"
                          value={maxDiscount}
                          onChange={(e) => setMaxDiscount(e.target.value)}
                          className="rounded-lg border border-[#dbefe8] px-2 py-1.5 text-[12px]"
                        />
                        <input
                          type="number"
                          min={1}
                          placeholder="Min order (Rp)"
                          value={minOrder}
                          onChange={(e) => setMinOrder(e.target.value)}
                          className="rounded-lg border border-[#dbefe8] px-2 py-1.5 text-[12px]"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSaveOverride(c.merchantId)}
                          className="cursor-pointer rounded-lg bg-[#08775c] px-3 py-1.5 text-[12px] font-extrabold text-white disabled:opacity-50"
                        >
                          Simpan Override
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
