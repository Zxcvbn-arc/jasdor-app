"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, CreditCard, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { StoreShell } from "@/components/layout/StoreShell";
import { Headbar } from "@/components/layout/Headbar";
import { Callout } from "@/components/ui/Callout";
import { STORE_INFO } from "@/data/storeData";
import { useCart } from "@/context/CartContext";
import { formatRupiah } from "@/lib/format";
import { buildKopsuOptionsPayload } from "@/lib/kopsu";

const displayFont = { fontFamily: 'var(--font-jasdor-manis-display), "Fredoka", system-ui, sans-serif' };

function makeCheckoutKey(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `chk-${crypto.randomUUID()}`;
  }
  return `chk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export default function KirimPage() {
  const router = useRouter();
  const { selectedBrand, selectedOutlet, cartOwner, cart, totalItems, totalPrice, clearCart } = useCart();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [nameError, setNameError] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [showSummary, setShowSummary] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [priceRefreshNeeded, setPriceRefreshNeeded] = useState(false);
  const checkoutKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (cart.length === 0) {
      router.replace("/cart");
    }
  }, [cart.length, router]);

  if (cart.length === 0) return null;

  const canCheckoutOnline = selectedOutlet?.source === "api";
  const helpWaUrl = `https://wa.me/${STORE_INFO.whatsappNumber}?text=${encodeURIComponent(
    `Halo ${STORE_INFO.name}, saya butuh bantuan pemesanan di outlet ${selectedOutlet?.name ?? "-"}.`
  )}`;

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    setPriceRefreshNeeded(false);

    if (!canCheckoutOnline) {
      setCheckoutError("Pilih outlet live terlebih dahulu untuk melanjutkan pembayaran online.");
      return;
    }
    if (
      !selectedOutlet ||
      selectedOutlet.brandId !== selectedBrand.id ||
      cartOwner?.merchantId !== selectedBrand.id ||
      cartOwner?.outletId !== selectedOutlet.id ||
      cart.some(
        (item) =>
          item.merchantId !== selectedBrand.id ||
          item.outletId !== selectedOutlet.id ||
          item.menuItem.brandId !== selectedBrand.id
      )
    ) {
      setCheckoutError("Isi keranjang tidak konsisten dengan merchant atau outlet terpilih. Kembali ke keranjang dan pilih ulang outlet.");
      return;
    }

    let valid = true;
    if (name.trim().length < 2) {
      setNameError("Isi nama pemesan minimal 2 huruf.");
      valid = false;
    } else {
      setNameError("");
    }

    const waDigits = phone.replace(/\D/g, "");
    if (waDigits.length < 9 || waDigits.length > 15) {
      setPhoneError("Isi nomor WhatsApp yang valid (contoh: 081234567890).");
      valid = false;
    } else {
      setPhoneError("");
    }

    if (!valid || submitting) return;

    setSubmitting(true);
    if (!checkoutKeyRef.current) {
      checkoutKeyRef.current = makeCheckoutKey();
    }
    try {
      // Never send prices from client — server recomputes everything from Kopsu + DB markup.
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkoutKey: checkoutKeyRef.current,
          customerName: name.trim(),
          customerWhatsapp: phone.trim(),
          merchantId: selectedBrand.id,
          outletId: selectedOutlet?.id,
          outletName: selectedOutlet?.name,
          items: cart.map((c) => ({
            productId: c.menuItem.id,
            merchantId: c.merchantId,
            outletId: c.outletId,
            qty: c.quantity,
            options: buildKopsuOptionsPayload(c.menuItem.optionGroups, c.selectedOptions),
            ...(c.note?.trim() ? { note: c.note.trim() } : {}),
          })),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data?.accessToken) {
          saveRecentToken(data.accessToken);
        }
        const errCode = data?.error?.code;
        if (errCode === "voucher_invalidated" || errCode === "cost_mismatch") {
          setPriceRefreshNeeded(true);
        }
        const msg = data?.error?.message || "Checkout gagal. Coba lagi sebentar.";
        setCheckoutError(msg);
        toast(msg);
        return;
      }

      if (data.accessToken) {
        saveRecentToken(data.accessToken);
      }
      clearCart();

      if (typeof data.snapRedirectUrl === "string" && data.snapRedirectUrl) {
        toast("Mengalihkan ke halaman pembayaran...");
        window.location.href = data.snapRedirectUrl;
        return;
      }

      router.push(`/pesanan?token=${encodeURIComponent(data.accessToken)}`);
    } catch {
      setCheckoutError("Tidak dapat terhubung ke server. Periksa koneksi Anda.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <StoreShell>
      <form onSubmit={handleCheckout} className="contents" noValidate>
        <Headbar backHref="/cart" kicker="Langkah terakhir" title="Pembayaran" />

        <div className="grid grid-cols-1 gap-4 px-[18px] py-3 md:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] md:items-start">
          <div className="space-y-4 rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
            <div>
              <label htmlFor="public-name" className="mb-1.5 block text-[13px] font-extrabold text-[#0f3b30]">
                Nama pemesan
              </label>
              <input
                id="public-name"
                type="text"
                maxLength={60}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError("");
                }}
                placeholder="Nama kamu"
                className="min-h-12 w-full rounded-full border-[1.5px] border-[#e4f4ef] bg-white px-3.5 py-[11px] text-[16px] font-semibold text-[#0f3b30] outline-none focus:border-[#08775c]"
              />
              {nameError && <p className="mt-1.5 text-[12px] font-bold text-[#b42318]">{nameError}</p>}
            </div>

            <div>
              <label htmlFor="public-phone" className="mb-1.5 block text-[13px] font-extrabold text-[#0f3b30]">
                Nomor WhatsApp (wajib)
              </label>
              <input
                id="public-phone"
                type="tel"
                inputMode="tel"
                maxLength={20}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (phoneError) setPhoneError("");
                }}
                placeholder="08xxxxxxxxxx"
                className="min-h-12 w-full rounded-full border-[1.5px] border-[#e4f4ef] bg-white px-3.5 py-[11px] text-[16px] font-semibold text-[#0f3b30] outline-none focus:border-[#08775c]"
              />
              {phoneError && <p className="mt-1.5 text-[12px] font-bold text-[#b42318]">{phoneError}</p>}
            </div>

            <div className="space-y-2 border-t border-[#dbefe8] pt-3 text-[13px]">
              <div>
                <span className="mb-0.5 block text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#065844]">
                  OUTLET
                </span>
                <span className="font-bold text-[#0f3b30]">{selectedOutlet?.name ?? "-"}</span>
                <span className="block whitespace-normal text-[10px] leading-relaxed text-[#53756c]">
                  {selectedOutlet?.address ?? "-"}
                </span>
              </div>
              <div>
                <span className="mb-0.5 block text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#065844]">
                  PEMBAYARAN
                </span>
                <span className="font-bold text-[#0f3b30]">
                  Midtrans Snap (QRIS / E-Wallet / VA) — pesanan diproses setelah pembayaran terkonfirmasi.
                </span>
              </div>
            </div>
          </div>

          <aside className="space-y-3 md:sticky md:top-[84px]">
            <div className="rounded-[24px] bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
              <button
                type="button"
                onClick={() => setShowSummary((s) => !s)}
                className="flex w-full cursor-pointer items-center justify-between text-left text-[13px] font-extrabold text-[#0f3b30]"
              >
                <span>
                  {showSummary
                    ? "Sembunyikan pesanan"
                    : `Lihat pesanan ${totalItems} item · ${formatRupiah(totalPrice)}`}
                </span>
                <ChevronDown
                  size={16}
                  className={`transition-transform ${showSummary ? "rotate-180" : ""}`}
                />
              </button>

              {showSummary && (
                <ul className="mt-3 space-y-2 border-t border-[#dbefe8] pt-3 text-[12px]">
                  {cart.map((c) => (
                    <li key={c.cartItemId} className="flex justify-between gap-2">
                      <span className="text-[#53756c]">
                        {c.quantity}× {c.menuItem.name}
                      </span>
                      <span className="font-bold text-[#0f3b30]">
                        {formatRupiah(c.unitPrice * c.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-3 flex justify-between border-t border-[#dbefe8] pt-3 text-[15px] font-extrabold text-[#0f3b30]">
                <span>Total perkiraan</span>
                <span className="text-[18px]" style={displayFont}>
                  {formatRupiah(totalPrice)}
                </span>
              </div>
              <p className="m-0 mt-1 text-[11px] text-[#53756c]">
                Total final dihitung dan diverifikasi oleh server sebelum pembayaran dibuat.
              </p>
            </div>

            {!canCheckoutOnline && (
              <Callout
                tone="warning"
                title="Outlet live diperlukan"
                description="Pilih outlet live (bukan data contoh lokal) untuk membayar lewat Midtrans."
              />
            )}

            {checkoutError && (
              <div className="space-y-2">
                <Callout tone="alert" title="Checkout belum dapat dilanjutkan" description={checkoutError} />
                {priceRefreshNeeded && (
                  <Link
                    href="/menu?refresh=1"
                    className="inline-flex min-h-10 w-full items-center justify-center rounded-full border border-[#08775c] bg-[#eaf7f1] px-4 py-2 text-[12px] font-extrabold text-[#065844] no-underline hover:bg-[#d6f5e9]"
                  >
                    Muat Ulang Harga Menu
                  </Link>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !canCheckoutOnline}
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#08775c] px-4 py-[11px] text-[14px] font-extrabold text-white shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition hover:bg-[#07664f] disabled:cursor-not-allowed disabled:opacity-55"
            >
              <CreditCard size={16} />
              {submitting ? "Membuat tagihan..." : "Bayar sekarang"}
            </button>

            <a
              href={helpWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full border border-[#dbefe8] bg-white px-4 py-2 text-[12px] font-extrabold text-[#065844] no-underline hover:bg-[#f2fcf8]"
            >
              <MessageCircle size={14} />
              Butuh bantuan? Chat WhatsApp
            </a>
          </aside>
        </div>
      </form>
    </StoreShell>
  );
}

function saveRecentToken(token: string) {
  try {
    const key = "jasdor_recent_order_tokens";
    const raw = localStorage.getItem(key);
    const list: string[] = raw ? JSON.parse(raw) : [];
    const next = [token, ...list.filter((t) => t !== token)].slice(0, 10);
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}
