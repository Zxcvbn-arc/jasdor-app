import Link from "next/link";
import { StoreShell } from "@/components/layout/StoreShell";

export default function NotFound() {
  return (
    <StoreShell>
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <span className="mb-2 block text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#065844]">
          404
        </span>
        <h1
          className="m-0 text-[26px] font-semibold text-[#0f3b30]"
          style={{ fontFamily: 'var(--font-jasdor-manis-display), "Fredoka", system-ui, sans-serif' }}
        >
          Halaman tidak ditemukan
        </h1>
        <p className="mt-2 max-w-sm text-[13px] text-[#53756c]">
          Tautan sudah tidak berlaku atau halaman yang kamu cari tidak tersedia.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#08775c] px-4 py-[11px] text-[14px] font-extrabold text-white no-underline shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition hover:bg-[#07664f] active:scale-[0.97]"
        >
          Kembali ke toko
        </Link>
      </div>
    </StoreShell>
  );
}
