"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Bell,
  ChevronDown,
  ChevronRight,
  Coffee,
  Copy,
  Lightbulb,
  MapPin,
  MessageCircle,
  QrCode,
  Search,
  Share2,
  ShoppingCart,
  Star,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import { StoreShell } from "@/components/layout/StoreShell";
import { Callout } from "@/components/ui/Callout";
import { BRANDS, OUTLETS, STORE_INFO, WIFI_OUTLETS } from "@/data/storeData";
import { useCart } from "@/context/CartContext";
import CartButton from "@/components/ui/CartButton";
import type { Outlet } from "@/types/store";

const HOW_STEPS = [
  {
    num: "01",
    title: "Cari favoritmu",
    desc: "Pilih brand dan outlet tempat ambil, lalu tentukan minuman berikut rasanya.",
    Icon: Star,
  },
  {
    num: "02",
    title: "Kirim lewat chat",
    desc: "Tekan Kirim pesanan. Pesan untuk jasdor_nugraha sudah tertulis otomatis, cukup dikirim tanpa diedit.",
    Icon: MessageCircle,
  },
  {
    num: "03",
    title: "Selesaikan pembayaran",
    desc: "Bayar sesuai total yang tertera. Pesananmu mulai dibuat begitu pembayaran diterima.",
    Icon: QrCode,
  },
  {
    num: "04",
    title: "Tunggu kabar, lalu ambil",
    desc: "Status dan nomor antrean ada di halaman pesanan. Kalau sudah siap, langsung ambil di outlet.",
    Icon: Bell,
  },
];

const BRAND_LOGOS: Record<string, string> = {
  kopken: "/brand-images/kopken.png",
  tomoro: "/brand-images/tomoro.jpg",
  janjiw: "/brand-images/janjijiwa.png",
  fore: "/brand-images/fore.png",
  chagee: "/brand-images/chagee.png",
  mixue: "/brand-images/mixue.png",
};

const BRAND_TINTS = [
  "bg-[#d6f5e9]",
  "bg-[#fff1d6]",
  "bg-[#e0eeff]",
  "bg-[#ffe3ec]",
];

const displayFont = { fontFamily: 'var(--font-jasdor-manis-display), "Fredoka", system-ui, sans-serif' };

export default function HomePage() {
  const [wifiOutlets, setWifiOutlets] = useState(WIFI_OUTLETS);
  const router = useRouter();
  const {
    selectedOutlet,
    cartOwner,
    totalItems,
    setSelectedBrandById,
    setSelectedOutlet,
    orders,
  } = useCart();
  const [locating, setLocating] = useState(false);
  const [showNearbyDropdown, setShowNearbyDropdown] = useState(false);
  const [locationQuery, setLocationQuery] = useState("");
  const [pendingCartSwitch, setPendingCartSwitch] = useState<
    { outlet: Outlet; targetName: string } | { brandId: string; targetName: string } | null
  >(null);

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/wifi", { cache: "no-store", signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((outlets: unknown) => {
        if (Array.isArray(outlets) && outlets.length > 0) {
          setWifiOutlets(outlets as typeof WIFI_OUTLETS);
        }
      })
      .catch(() => {
        // Keep the locally configured passwords if the scraper is unavailable.
      });

    return () => controller.abort();
  }, []);

  const selectOutlet = (outlet: Outlet) => {
    const changesCartOwner =
      cartOwner?.merchantId !== outlet.brandId || cartOwner?.outletId !== outlet.id;
    if (totalItems > 0 && changesCartOwner) {
      setPendingCartSwitch({ outlet, targetName: outlet.name });
      setShowNearbyDropdown(false);
      return;
    }
    if (setSelectedOutlet(outlet)) router.push("/menu");
  };

  const selectBrand = (brandId: string, targetName: string) => {
    if (totalItems > 0 && cartOwner?.merchantId !== brandId) {
      setPendingCartSwitch({ brandId, targetName });
      return;
    }
    if (setSelectedBrandById(brandId)) router.push("/outlet");
  };

  const normalizedQuery = locationQuery.trim().toLowerCase();
  const nearbyOutlets = [...OUTLETS]
    .filter((outlet) => {
      if (!normalizedQuery) return true;
      return (
        outlet.name.toLowerCase().includes(normalizedQuery) ||
        outlet.address.toLowerCase().includes(normalizedQuery)
      );
    })
    .sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99));

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast("Link toko disalin.");
    } catch {
      toast("Link toko disalin.");
    }
  };

  const handleCopyWifi = async (password: string) => {
    try {
      await navigator.clipboard.writeText(password);
      toast("Password WiFi disalin.");
    } catch {
      toast("Password WiFi disalin.");
    }
  };

  const handleLocate = () => {
    if (showNearbyDropdown) {
      setShowNearbyDropdown(false);
      return;
    }
    setLocating(true);
    if (!navigator.geolocation) {
      setTimeout(() => {
        setLocating(false);
        setShowNearbyDropdown(true);
      }, 400);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      () => {
        setLocating(false);
        setShowNearbyDropdown(true);
      },
      () => {
        setLocating(false);
        setShowNearbyDropdown(true);
      },
      { timeout: 3000 }
    );
  };

  return (
    <StoreShell>
      {/* 1. Masthead */}
      <header className="flex mb-4 flex-col relative items-start gap-3.5 px-[18px]  pb-3.5 pt-5">
        <span className="mt-2 inline-flex items-center gap-1.5 rounded-full  bg-[#1f9d55]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#146c3a]">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#1f9d55] shadow-[0_0_0_3px_rgba(31,157,85,0.18)]" />
          We are open
        </span>
        <div className="flex items-center gap-3.5">
          <div
            className="mt-1 grid h-11 w-11 shrink-0 -rotate-6 place-items-center rounded-[14px] bg-[#775408] text-white shadow-[0_4px_12px_rgba(119,84,8,0.22)]"
            aria-hidden="true"
          >
            <Coffee size={22} />
          </div>

          <div className="min-w-0 flex-1">
            <h1
              className="m-0 text-[24px] font-semibold leading-[1.1] tracking-tight text-[#0f3b30]"
              style={displayFont}
            >
              {STORE_INFO.name}
            </h1>

            <p className="mt-1 text-[13px] font-medium leading-[1.4] text-[#53756c]">
              {STORE_INFO.tagline}
            </p>
          </div>
        </div>

        {/* cart button */}
        <div className="absolute right-5">
          <CartButton />
        </div>
      </header>

      {/* 2. Nearest Outlet */}
      <section aria-labelledby="public-nearby-title">
        <div
          className="mx-[18px] grid overflow-hidden rounded-[24px] bg-white shadow-[0_2px_10px_rgba(15,59,48,0.08)]"
          aria-busy={locating}
        >
          {locating ? (
            <div className="space-y-2 p-4">
              <div className="text-[12px] font-bold text-[#53756c]">
                Mencari outlet di sekitarmu...
              </div>
              <div className="h-4 w-3/4 animate-pulse rounded-full bg-[#dbefe8]" />
              <div className="h-4 w-1/2 animate-pulse rounded-full bg-[#dbefe8]" />
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={handleLocate}
                aria-expanded={showNearbyDropdown}
                className="flex w-full cursor-pointer items-center justify-between gap-2.5 border-0 bg-transparent px-3.5 py-3 text-left transition hover:bg-[#08775c]/[0.06]"
              >
                <div>
                  <span className="mb-0.5 block text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#065844]">
                    LOKASI
                  </span>
                  <span className="flex items-center gap-1.5 text-[13px] font-extrabold leading-[1.4] text-[#0f3b30]">
                    <MapPin size={15} className="text-[#08775c]" />
                    Pakai lokasiku untuk mencari outlet terdekat
                  </span>
                </div>
                <ChevronDown
                  size={16}
                  className={`shrink-0 text-[#53756c] transition-transform ${showNearbyDropdown ? "rotate-180" : ""
                    }`}
                />
              </button>

              <div className="px-3.5 pb-3 pt-1">
                <div className="relative">
                  <Search
                    size={15}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#53756c]"
                  />
                  <input
                    type="search"
                    value={locationQuery}
                    onChange={(e) => {
                      setLocationQuery(e.target.value);
                      setShowNearbyDropdown(true);
                    }}
                    onFocus={() => setShowNearbyDropdown(true)}
                    placeholder="Ketik nama outlet atau daerah (misal: thamrin)"
                    aria-label="Cari outlet atau lokasi secara manual"
                    className="min-h-10 w-full rounded-full border-[1.5px] border-[#e4f4ef] bg-[#f2fcf8] py-2 pl-9 pr-3.5 text-[13px] font-semibold text-[#0f3b30] outline-none transition placeholder:font-normal placeholder:text-[#53756c] focus:border-[#08775c] focus:bg-white"
                  />
                </div>
              </div>

              {showNearbyDropdown && (
                <div className="max-h-72 divide-y divide-[#dbefe8] overflow-y-auto border-t border-[#dbefe8]">
                  {nearbyOutlets.length === 0 ? (
                    <div className="px-3.5 py-4 text-center text-[12px] font-medium text-[#53756c]">
                      Outlet untuk &ldquo;{locationQuery.trim()}&rdquo; tidak ditemukan.
                    </div>
                  ) : (
                    nearbyOutlets.map((outlet) => (
                      <button
                        key={outlet.id}
                        type="button"
                        disabled={!outlet.isOpen}
                        onClick={() => {
                          selectOutlet(outlet);
                        }}
                        className={`flex w-full items-center justify-between gap-3 border-0 bg-transparent px-3.5 py-3 text-left transition ${outlet.isOpen
                          ? "cursor-pointer hover:bg-[#08775c]/[0.06]"
                          : "cursor-not-allowed opacity-55"
                          }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase ${outlet.isOpen
                                ? "bg-[#d6f5e9] text-[#065844]"
                                : "bg-red-100 text-[#b42318]"
                                }`}
                            >
                              {outlet.isOpen ? "BUKA" : "TUTUP"}
                            </span>
                            {outlet.distanceKm !== undefined && (
                              <span className="text-[11px] font-bold text-[#08775c]">
                                {outlet.distanceKm} km
                              </span>
                            )}
                          </div>
                          <div className="mt-1 truncate text-[13px] font-extrabold text-[#0f3b30]">
                            {outlet.name}
                          </div>
                          <div className="truncate text-[11px] text-[#53756c]">
                            {outlet.address}
                          </div>
                        </div>
                        {outlet.isOpen && (
                          <ChevronRight size={15} className="shrink-0 text-[#53756c]" />
                        )}
                      </button>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* 3. Brand Picker */}
      <h2 className="m-0 flex items-baseline justify-between gap-2 px-[18px] pb-2.5 pt-4 text-[15px] font-extrabold text-[#0f3b30]">
        Pilih brand <span className="text-[11px] font-normal text-[#53756c]">Lihat outlet dan menunya</span>
      </h2>
      <div className="mx-[18px] mb-8 grid grid-cols-1 gap-3">
        {BRANDS.map((brand, idx) => (
          <button
            key={brand.id}
            type="button"
            onClick={() => selectBrand(brand.id, brand.name)}
            className={`flex min-h-[76px] cursor-pointer items-center gap-3 rounded-[24px] border-0 p-3 text-left shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition hover:brightness-[0.97] active:translate-y-px active:scale-[0.99] ${BRAND_TINTS[idx % 4]}`}
          >
            <div
              className="grid h-[52px] w-[74px] shrink-0 place-items-center overflow-hidden rounded-[12px] bg-white p-1.5 text-[13px] font-bold text-[#0f3b30]"
              style={displayFont}
            >
              {BRAND_LOGOS[brand.id] ? (
                <Image
                  loading="eager"
                  src={BRAND_LOGOS[brand.id]}
                  alt={`Logo ${brand.name}`}
                  width={74}
                  height={52}
                  className="h-full w-full object-contain"
                />
              ) : (
                brand.shortCode
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[16px] font-semibold text-[#0f3b30]" style={displayFont}>
                {brand.name}
              </div>
              <div className="mt-0.5 text-[11px] leading-[1.35] text-[#53756c]">
                {brand.statusText}
              </div>
            </div>
            <div
              className="ml-auto grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-[#0f3b30] text-white"
              aria-hidden="true"
            >
              <ChevronRight size={16} />
            </div>
          </button>
        ))}
      </div>

      {/* 6. WiFi Outlet */}
      <h2 className="m-0 flex items-baseline justify-between gap-2 px-[18px] pb-2.5 pt-4 text-[15px] font-extrabold text-[#0f3b30]">
        WiFi outlet <span className="text-[11px] font-normal text-[#53756c]">Ketuk untuk menyalin password</span>
      </h2>
      <div className="mx-[18px] mb-3 grid overflow-hidden rounded-[24px] bg-white shadow-[0_2px_10px_rgba(15,59,48,0.08)] divide-y divide-[#dbefe8] md:grid-flow-col md:auto-cols-fr md:divide-x md:divide-y-0">
        {wifiOutlets.map((wifi) => (
          <button
            key={wifi.ssid}
            type="button"
            onClick={() => handleCopyWifi(wifi.password)}
            className="flex w-full cursor-pointer items-center justify-between gap-2.5 border-0 bg-transparent px-3.5 py-3 text-left transition hover:bg-[#08775c]/[0.06]"
          >
            <div className="flex items-center gap-3">
              <span className="grid h-[30px] w-[52px] shrink-0 place-items-center overflow-hidden rounded-lg bg-white p-1">
                <Image
                  src={
                    wifi.code === "KK"
                      ? BRAND_LOGOS.kopken
                      : wifi.code === "TM"
                        ? BRAND_LOGOS.tomoro
                        : BRAND_LOGOS.fore
                  }
                  alt={`Logo ${wifi.brand}`}
                  width={52}
                  height={30}
                  className="h-full w-full object-contain"
                />
              </span>
              <div>
                <span className="mb-0.5 flex items-center justify-center gap-1 text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#065844]">
                  <Wifi size={10} className="mb-1 text-[#08775c]" />
                  {wifi.ssid}
                </span>
                <span className="flex items-center gap-1.5 text-[13px] font-extrabold leading-[1.4] text-[#0f3b30]">
                  {wifi.password}
                </span>
              </div>
            </div>
            <Copy size={15} className="shrink-0 text-[#53756c]" />
          </button>
        ))}
      </div>


      <div className="flex flex-col">
        <h2 className="m-0 flex items-baseline justify-between gap-2 px-[18px] pb-2.5 pt-4 text-[15px] font-extrabold text-[#0f3b30]">
          Informasi Lebih Lanjut & Ulasan <span className="text-[11px] font-normal text-[#53756c]">Ketahui lebih lanjut mengenai jasdor</span>
        </h2>
        {/* 4. Top Utility Bar */}
        <div className="mx-[18px] mb-2 grid overflow-hidden rounded-[24px] bg-white shadow-[0_2px_10px_rgba(15,59,48,0.08)] divide-y divide-[#dbefe8] md:grid-flow-col md:auto-cols-fr md:divide-x md:divide-y-0">

          <button
            type="button"
            onClick={handleShare}
            className="flex w-full cursor-pointer items-center justify-between gap-2.5 border-0 bg-transparent px-3.5 py-3 text-left transition hover:bg-[#08775c]/[0.06]"
          >
            <div>
              <span className="mb-0.5 block text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#065844]">
                BAGIKAN
              </span>
              <span className="flex items-center gap-1.5 text-[13px] font-extrabold leading-[1.4] text-[#0f3b30]">
                Kirim link toko ini ke teman
              </span>
            </div>
            <Share2 size={16} className="shrink-0 text-[#53756c]" />
          </button>

          <Link
            href="/testimoni"
            className="flex w-full items-center justify-between gap-2.5 px-3.5 py-3 text-left no-underline transition hover:bg-[#08775c]/[0.06]"
          >
            <div>
              <span className="mb-0.5 block text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#065844]">
                TESTIMONI
              </span>
              <span className="flex items-center gap-1.5 text-[13px] font-extrabold leading-[1.4] text-[#0f3b30]">
                Lihat 22 testimoni pembeli
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-0.5" aria-label="Rating 5 dari 5 bintang">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  size={14}
                  className="fill-[#f59e0b] text-[#f59e0b]"
                />
              ))}
            </div>
          </Link>
        </div>

        {/* 5. Contact & Pickup Bar */}
        <div className="mx-[18px] mb-3 grid overflow-hidden rounded-[24px] bg-white shadow-[0_2px_10px_rgba(15,59,48,0.08)] divide-y divide-[#dbefe8] md:grid-flow-col md:auto-cols-fr md:divide-x md:divide-y-0">
          <a
            href={`https://wa.me/${STORE_INFO.whatsappNumber}?text=Halo%20jasdor%2C%20aku%20mau%20tanya.`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-between gap-2.5 px-3.5 py-3 text-left no-underline transition hover:bg-[#08775c]/[0.06]"
          >
            <div>
              <span className="mb-0.5 block text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#065844]">
                WHATSAPP
              </span>
              <span className="flex items-center gap-1.5 text-[13px] font-extrabold leading-[1.4] text-[#0f3b30]">
                {STORE_INFO.whatsappNumber}
              </span>
            </div>
            <ArrowUpRight size={16} className="shrink-0 text-[#53756c]" />
          </a>

          <a
            href={STORE_INFO.whatsappChannelUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-between gap-2.5 px-3.5 py-3 text-left no-underline transition hover:bg-[#08775c]/[0.06]"
          >
            <div>
              <span className="mb-0.5 block text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#065844]">
                CHANNEL
              </span>
              <span className="flex items-center gap-1.5 text-[13px] font-extrabold leading-[1.4] text-[#0f3b30]">
                Ikuti channel WhatsApp
              </span>
            </div>
            <ArrowUpRight size={16} className="shrink-0 text-[#53756c]" />
          </a>
        </div>
      </div>


      {/* 6. Service Fee Notice */}
      <Callout
        tone="info"
        title="Harga sudah termasuk biaya layanan"
        description="Pesanan diambil sendiri di outlet. Pilih menu, lalu kirim pesanannya ke jasdor lewat WhatsApp. Pembayaran dan kabar pesanan diurus di chat itu."
      />

      {/* 7. How It Works */}
      <section className="mx-[18px] mb-4 mt-2 rounded-[24px] p-5 ">
        <div className="text-center">
          <span className="inline-block rounded-full bg-[#0f3b30] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white">
            Panduan singkat
          </span>

          <h2
            className="mt-2 text-[20px] font-semibold text-[#0f3b30]"
            style={displayFont}
          >
            Empat langkah sampai kopimu siap.
          </h2>
        </div>

        <ol className="mt-5 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-2">
          {HOW_STEPS.map(({ num, title, desc, Icon }) => (
            <li
              key={num}
              className="flex items-center gap-3 rounded-[18px] border border-[#e4f4ef] bg-[#ffffff] p-3.5 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_4px_12px_rgba(15,59,48,0.08)]"
            >
              <span className="text-[11px] font-extrabold text-[#9bb9ae]">
                {num}
              </span>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#08775c] text-white">
                <Icon size={18} strokeWidth={2.1} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="m-0 text-[13px] font-extrabold text-[#0f3b30]">
                  {title}
                </h3>
                <p className="m-0 mt-1 text-[11px] leading-relaxed text-[#53756c]">
                  {desc}
                </p>
              </div>
            </li>
          ))}
        </ol>


        <aside className="mt-4 flex items-start gap-3 rounded-[18px] bg-[#bcefdd] p-3.5 text-[12px]">
          <Lightbulb size={18} className="mt-0.5 shrink-0 text-[#08775c]" />
          <div>
            <strong className="block text-[#0f3b30]">Perlu diingat</strong>
            <span className="text-[#53756c]">
              Harga bisa beda di tiap outlet. Menu yang tidak tampil biasanya sedang kosong di outlet pilihanmu, coba outlet lain ya.
            </span>
          </div>
        </aside>
      </section>

      {pendingCartSwitch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="home-cart-switch-title"
            className="w-full max-w-sm space-y-3 rounded-[24px] bg-white p-5 shadow-2xl"
          >
            <h2 id="home-cart-switch-title" className="m-0 text-[16px] font-extrabold text-[#0f3b30]">
              Pindah merchant atau outlet?
            </h2>
            <p className="m-0 text-[13px] text-[#53756c]">
              Keranjang saat ini berisi <strong>{totalItems} item</strong> dari{" "}
              <strong>{selectedOutlet?.name ?? "outlet sebelumnya"}</strong>. Pindah ke{" "}
              <strong>{pendingCartSwitch.targetName}</strong> akan mengosongkan keranjang. Lanjutkan?
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingCartSwitch(null)}
                className="min-h-11 flex-1 cursor-pointer rounded-full bg-[#f2fcf8] px-4 text-[13px] font-extrabold text-[#065844]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const action = pendingCartSwitch;
                  if (!action) return;
                  setPendingCartSwitch(null);
                  const changed = "outlet" in action
                    ? setSelectedOutlet(action.outlet, true)
                    : setSelectedBrandById(action.brandId, true);
                  if (!changed) return;
                  toast("Keranjang dikosongkan karena berpindah pilihan.");
                  router.push("outlet" in action ? "/menu" : "/outlet");
                }}
                className="min-h-11 flex-1 cursor-pointer rounded-full bg-[#b42318] px-4 text-[13px] font-extrabold text-white"
              >
                Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}
    </StoreShell>
  );
}
