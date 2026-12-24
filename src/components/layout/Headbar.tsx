"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

interface HeadbarProps {
  /** Kosongkan atau isi "back" untuk menggunakan router.back() */
  backHref?: string;
  /** Opsional: path cadangan jika tidak ada riwayat navigasi sebelumnya */
  fallbackHref?: string;
  kicker?: string;
  title: string;
  rightSlot?: React.ReactNode;
  children?: React.ReactNode;
}

export function Headbar({
  backHref,
  fallbackHref = "/",
  kicker,
  title,
  rightSlot,
  children,
}: HeadbarProps) {
  const router = useRouter();

  const useHistoryBack = !backHref || backHref === "back";

  const buttonClassName =
    "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-[#0f3b30] shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition hover:bg-[#08775c]/[0.06] cursor-pointer";

  const handleBack = () => {
    // Cek apakah ada riwayat di dalam tab browser saat ini
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push(fallbackHref);
    }
  };

  return (
    <div className="sticky top-0 z-20 border-b border-[#dbefe8] bg-[#f2fcf8]">
      <header className="flex min-h-16 items-center gap-3 px-[18px] py-2.5">
        {useHistoryBack ? (
          <button
            type="button"
            onClick={handleBack}
            className={buttonClassName}
            aria-label="Kembali"
          >
            <ArrowLeft size={18} strokeWidth={2.25} />
          </button>
        ) : (
          <Link href={backHref} className={buttonClassName} aria-label="Kembali">
            <ArrowLeft size={18} strokeWidth={2.25} />
          </Link>
        )}

        <div className="min-w-0 flex-1">
          {kicker && (
            <span className="block text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#065844]">
              {kicker}
            </span>
          )}
          <h1
            className="m-0 truncate text-[15px] font-semibold leading-[1.2]"
            style={{
              fontFamily:
                'var(--font-jasdor-manis-display), "Fredoka", system-ui, sans-serif',
            }}
          >
            {title}
          </h1>
        </div>
        {rightSlot && <div className="flex items-center gap-2">{rightSlot}</div>}
      </header>
      {children}
    </div>
  );
}