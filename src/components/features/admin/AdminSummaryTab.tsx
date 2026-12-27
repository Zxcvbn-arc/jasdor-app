"use client";

import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { KpiCard } from "./KpiCard";
import type { DashboardData } from "./types";

interface AdminSummaryTabProps {
  dashboard: DashboardData;
  days: 1 | 7 | 30;
  onChangeDays: (days: 1 | 7 | 30) => void;
  onRefresh: () => void;
  onQuickFilterOrders: (status: string) => void;
}

export function AdminSummaryTab({
  dashboard,
  days,
  onChangeDays,
  onRefresh,
  onQuickFilterOrders,
}: AdminSummaryTabProps) {
  const maxRevenue = Math.max(1, ...dashboard.daily.map((d) => d.revenue));

  return (
    <section className="mt-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          {([1, 7, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => onChangeDays(d)}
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
            onClick={onRefresh}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[12px] font-bold text-[#065844]"
          >
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </div>

      {(dashboard.kpi.awaitingApprovalCount > 0 ||
        dashboard.kpi.waitingKopsuCount > 0 ||
        dashboard.kpi.problemCount > 0) && (
        <div className="flex flex-wrap gap-2">
          {dashboard.kpi.awaitingApprovalCount > 0 && (
            <button
              type="button"
              onClick={() => onQuickFilterOrders("DIBAYAR")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#e0eeff] px-4 py-2 text-[12px] font-extrabold text-[#175cd3]"
            >
              <AlertTriangle size={14} />
              {dashboard.kpi.awaitingApprovalCount} perlu disetujui &amp; dikirim ke Kopsu
            </button>
          )}
          {dashboard.kpi.waitingKopsuCount > 0 && (
            <button
              type="button"
              onClick={() => onQuickFilterOrders("MENUNGGU_BAYAR_KOPSU")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#fff1d6] px-4 py-2 text-[12px] font-extrabold text-[#8a5a00]"
            >
              <AlertTriangle size={14} />
              {dashboard.kpi.waitingKopsuCount} perlu dibayar ke Kopsu
            </button>
          )}
          {dashboard.kpi.problemCount > 0 && (
            <button
              type="button"
              onClick={() => onQuickFilterOrders("PERLU_REFUND")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-red-100 px-4 py-2 text-[12px] font-extrabold text-[#b42318]"
            >
              <AlertTriangle size={14} />
              {dashboard.kpi.problemCount} order bermasalah / refund
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard
          label="Omzet"
          value={formatRupiah(dashboard.kpi.revenueIdr)}
          sub={`${dashboard.kpi.revenueOrders} order dibayar`}
        />
        <KpiCard label="Modal Kopsu" value={formatRupiah(dashboard.kpi.costIdr)} />
        <KpiCard
          label={`Biaya Gateway${dashboard.kpi.gatewayFeeIsEstimate ? " (est.)" : ""}`}
          value={formatRupiah(dashboard.kpi.gatewayFeeIdr)}
        />
        <KpiCard
          label="Laba Bersih"
          value={formatRupiah(dashboard.kpi.netProfitIdr)}
          sub={`Refund: ${formatRupiah(dashboard.kpi.refundedLossIdr)}`}
        />
        <KpiCard label="Total Order" value={String(dashboard.kpi.totalOrders)} />
        <KpiCard
          label="Pelanggan"
          value={`${dashboard.kpi.newCustomers} baru / ${dashboard.kpi.repeatCustomers} repeat`}
        />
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
  );
}
