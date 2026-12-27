"use client";

import React from "react";
import type { ReviewRow } from "./types";

interface AdminReviewsTabProps {
  reviews: ReviewRow[];
  onToggleReview: (id: string, nextVisible: boolean) => void;
}

export function AdminReviewsTab({ reviews, onToggleReview }: AdminReviewsTabProps) {
  return (
    <section className="mt-4 space-y-2">
      {reviews.map((r) => (
        <div
          key={r.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)]"
        >
          <div className="text-[12px]">
            <p className="m-0 font-extrabold">
              {r.customerName} · {r.orderCode} · {"★".repeat(r.rating)}
            </p>
            <p className="m-0 text-[#53756c]">{r.comment || "(Tanpa komentar)"}</p>
          </div>
          <button
            type="button"
            onClick={() => onToggleReview(r.id, !r.isVisible)}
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
  );
}
