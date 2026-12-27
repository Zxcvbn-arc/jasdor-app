"use client";

import React from "react";
import { formatRupiah } from "@/lib/format";
import { formatWib } from "./helpers";
import type { AdminOrderRow } from "./types";

interface AdminTransactionsTabProps {
  orders: AdminOrderRow[];
  query: string;
  statusFilter: string;
  onQueryChange: (q: string) => void;
  onStatusFilterChange: (status: string) => void;
  onApply: () => void;
  onSelectOrder: (orderId: string) => void;
}

export function AdminTransactionsTab({
  orders,
  query,
  statusFilter,
  onQueryChange,
  onStatusFilterChange,
  onApply,
  onSelectOrder,
}: AdminTransactionsTabProps) {
  return (
    <section className="mt-4 space-y-3">
      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Cari kode / WA / nama / outlet..."
          className="min-h-10 rounded-full border border-[#dbefe8] bg-white px-4 text-[13px]"
        />
        <select
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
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
          onClick={onApply}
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
                    onClick={() => onSelectOrder(o.id)}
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
  );
}
