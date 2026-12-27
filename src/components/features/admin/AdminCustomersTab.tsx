"use client";

import React from "react";
import { formatRupiah } from "@/lib/format";
import { formatWib } from "./helpers";
import type { CustomerRow } from "./types";

export function AdminCustomersTab({ customers }: { customers: CustomerRow[] }) {
  return (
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
              <td className="p-3">
                {c.paidOrders} / {c.totalOrders}
              </td>
              <td className="p-3 font-bold">{formatRupiah(c.totalSpentIdr)}</td>
              <td className="p-3 text-[#53756c]">{c.lastOrderAt ? formatWib(c.lastOrderAt) : "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
