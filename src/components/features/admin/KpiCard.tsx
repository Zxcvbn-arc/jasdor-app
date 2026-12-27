"use client";

import React from "react";

export function KpiCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[20px] bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
      <p className="m-0 text-[11px] font-bold text-[#53756c]">{label}</p>
      <p className="m-0 mt-1 text-[17px] font-extrabold text-[#0f3b30]">{value}</p>
      {sub && <p className="m-0 mt-0.5 text-[10px] text-[#53756c]">{sub}</p>}
    </div>
  );
}
