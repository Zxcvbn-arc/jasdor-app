"use client";

import React, { useState } from "react";
import { MessageSquareQuote, X } from "lucide-react";
import { StoreShell } from "@/components/layout/StoreShell";
import { Headbar } from "@/components/layout/Headbar";
import { TESTIMONI_PHOTOS } from "@/data/storeData";

export default function TestimoniPage() {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  return (
    <StoreShell>
      <Headbar
        backHref="/"
        kicker="jasdor"
        title="Testimoni"
        rightSlot={
          <span className="rounded-full bg-[#dbefe8] px-3 py-1 text-[11px] font-extrabold text-[#0f3b30]">
            {TESTIMONI_PHOTOS.length} foto
          </span>
        }
      />

      <ul className="columns-2 gap-2 px-4 pb-6 pt-3 sm:columns-3">
        {TESTIMONI_PHOTOS.map((photo, idx) => (
          <li key={photo.id} className="mb-2 break-inside-avoid">
            <button
              type="button"
              onClick={() => setActiveIndex(idx)}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-[18px] bg-white p-4 text-center shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition hover:bg-[#08775c]/[0.06]"
              style={{ minHeight: idx % 2 === 0 ? 150 : 190 }}
            >
              <MessageSquareQuote size={24} className="text-[#08775c]" />
              <span className="text-[12px] font-extrabold text-[#0f3b30]">
                {photo.title}
              </span>
              <span className="text-[11px] text-[#53756c]">{photo.caption}</span>
            </button>
          </li>
        ))}
      </ul>

      {activeIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col bg-black/90 text-white"
        >
          <div className="flex items-center justify-between p-4">
            <span className="text-[13px] font-bold">
              {activeIndex + 1} / {TESTIMONI_PHOTOS.length}
            </span>
            <button
              type="button"
              onClick={() => setActiveIndex(null)}
              className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white"
              aria-label="Tutup lightbox"
            >
              <X size={20} />
            </button>
          </div>
          <div className="flex flex-1 snap-x snap-mandatory overflow-x-auto">
            {TESTIMONI_PHOTOS.map((photo) => (
              <div
                key={photo.id}
                className="flex w-full shrink-0 snap-center flex-col items-center justify-center p-6 text-center"
              >
                <div className="flex max-w-sm flex-col items-center gap-3 rounded-[24px] bg-white/10 p-8">
                  <MessageSquareQuote size={40} className="text-[#90c2b6]" />
                  <h3
                    className="m-0 text-[20px]"
                    style={{ fontFamily: 'var(--font-jasdor-manis-display), "Fredoka", system-ui, sans-serif' }}
                  >
                    {photo.title}
                  </h3>
                  <p className="m-0 text-[13px] text-white/80">{photo.caption}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </StoreShell>
  );
}
