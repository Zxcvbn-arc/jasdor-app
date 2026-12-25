"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { StoreShell } from "@/components/layout/StoreShell";
import { Headbar } from "@/components/layout/Headbar";
import { Callout } from "@/components/ui/Callout";
import CartButton from "@/components/ui/CartButton";
import { OUTLETS } from "@/data/storeData";
import { useCart } from "@/context/CartContext";
import { fetchOutlets } from "@/lib/kopsuClient";
import type { Outlet } from "@/types/store";

export default function OutletPage() {
  const router = useRouter();
  const { selectedBrand, selectedOutlet, cartOwner, setSelectedOutlet, totalItems } = useCart();
  const [query, setQuery] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [outlets, setOutlets] = useState<Outlet[]>(() =>
    OUTLETS.filter((o) => o.brandId === selectedBrand.id)
  );
  const [loading, setLoading] = useState(false);
  const [dataSource, setDataSource] = useState<"api" | "local">("local");
  const [apiNotice, setApiNotice] = useState<string | null>(null);
  const [pendingOutlet, setPendingOutlet] = useState<Outlet | null>(null);

  const loadOutlets = useCallback(
    async (
      searchText: string,
      loc: { lat: number; lng: number } | null,
      notify = false,
      signal?: AbortSignal
    ) => {
      setLoading(true);
      try {
        const live = await fetchOutlets(
          selectedBrand.id,
          {
            q: searchText,
            lat: loc?.lat,
            lng: loc?.lng,
          },
          signal
        );
        if (signal?.aborted) return;
        setOutlets(live);
        setDataSource("api");
        setApiNotice(null);
        if (notify) toast("Daftar outlet diperbarui dari API.");
      } catch (err) {
        if (signal?.aborted || (err instanceof Error && err.name === "AbortError")) return;
        const fallback = OUTLETS.filter((o) => o.brandId === selectedBrand.id).filter(
          (o) =>
            o.name.toLowerCase().includes(searchText.toLowerCase()) ||
            o.address.toLowerCase().includes(searchText.toLowerCase())
        );
        setOutlets(fallback);
        setDataSource("local");
        const message = err instanceof Error ? err.message : "API outlet belum tersedia.";
        setApiNotice(`${message} Menampilkan data lokal.`);
        if (notify) toast("Menampilkan data outlet lokal.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [selectedBrand.id]
  );

  useEffect(() => {
    const trimmed = query.trim();
    // Skip single-character text queries to avoid wasting menu quota
    if (trimmed.length === 1 && !coords) return;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      void loadOutlets(trimmed, coords, false, controller.signal);
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, coords, loadOutlets]);

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      toast("Browser tidak mendukung geolokasi.");
      return;
    }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        toast("Mengurutkan dari outlet terdekat.");
      },
      () => {
        setLoading(false);
        toast("Izin lokasi ditolak.");
      },
      { timeout: 6000 }
    );
  };

  return (
    <StoreShell>
      <Headbar
        backHref="/"
        kicker={`Pilih outlet${dataSource === "api" ? " · Live API" : ""}`}
        title={`${selectedBrand.name} · ${outlets.length} outlet`}
        rightSlot={
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => loadOutlets(query, coords, true)}
              className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full bg-white text-[#0f3b30] shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition hover:bg-[#08775c]/[0.06]"
              aria-label="Refresh status"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            </button>
            <CartButton />
          </div>
        }
      >
        <div className="flex flex-wrap items-center gap-2 px-[18px] pb-3">
          <div className="relative min-w-[200px] flex-1">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#53756c]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari outlet atau daerah (misal: tebet)"
              className="min-h-12 w-full rounded-full border-[1.5px] border-[#e4f4ef] bg-white py-[11px] pl-10 pr-3.5 text-[16px] font-semibold leading-normal text-[#0f3b30] shadow-[0_2px_10px_rgba(15,59,48,0.08)] outline-none focus:border-[#08775c]"
            />
          </div>
          <button
            type="button"
            onClick={handleUseLocation}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-4 py-[11px] text-[14px] font-extrabold text-[#0f3b30] shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition hover:bg-[#08775c]/[0.06] active:scale-[0.97]"
          >
            <MapPin size={15} />
            Lokasi saya
          </button>
        </div>
      </Headbar>

      <div className="grid grid-cols-1 gap-4 px-[18px] py-3 md:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] md:items-start">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {loading && outlets.length === 0
            ? Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-[20px] bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)]"
              />
            ))
            : outlets.map((outlet) => {
              const isSelected = selectedOutlet?.id === outlet.id;
              return (
                <button
                  key={outlet.id}
                  type="button"
                  disabled={!outlet.isOpen}
                  onClick={() => {
                    const isDifferentOutlet =
                      cartOwner?.outletId !== outlet.id ||
                      cartOwner?.merchantId !== outlet.brandId;
                    if (totalItems > 0 && isDifferentOutlet) {
                      setPendingOutlet(outlet);
                      return;
                    }
                    setSelectedOutlet(outlet);
                    router.push("/menu");
                  }}
                  className={`flex flex-col items-start gap-1.5 rounded-[20px] bg-white p-4 text-left shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition ${!outlet.isOpen
                    ? "cursor-not-allowed opacity-55"
                    : "cursor-pointer hover:bg-[#08775c]/[0.06] active:scale-[0.99]"
                    } ${isSelected ? "ring-2 ring-[#08775c]" : ""}`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${outlet.isOpen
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
                    {isSelected && (
                      <span className="text-[10px] font-extrabold text-[#08775c]">
                        OUTLET TERPILIH
                      </span>
                    )}
                  </div>
                  <div className="text-[14px] font-extrabold text-[#0f3b30]">
                    {outlet.name}
                  </div>
                  <div className="text-[12px] text-[#53756c]">{outlet.address}</div>
                  {outlet.hours && (
                    <div className="text-[11px] font-semibold text-[#77948c]">
                      Jam buka: {outlet.hours}
                    </div>
                  )}
                </button>
              );
            })}

          {!loading && outlets.length === 0 && (
            <div className="col-span-full rounded-[20px] bg-white p-6 text-center text-[13px] text-[#53756c] shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
              Outlet tidak ditemukan. Coba kata kunci lain.
            </div>
          )}
        </div>

        <aside className="space-y-3 md:sticky md:top-[84px]">
          <Callout
            tone="info"
            title="Cari yang paling dekat"
            description="Pilih outlet yang berstatus BUKA untuk melihat daftar menu dan harga."
          />
          {apiNotice && (
            <Callout
              tone="warning"
              title="Mode data lokal"
              description={apiNotice}
            />
          )}
          {selectedBrand.isPaused && selectedBrand.notice && (
            <Callout
              tone="alert"
              title={`${selectedBrand.name} sedang tutup`}
              description={selectedBrand.notice}
            />
          )}
        </aside>
      </div>

      {pendingOutlet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="switch-outlet-title" className="w-full max-w-sm space-y-3 rounded-[24px] bg-white p-5 shadow-2xl">
            <h2 className="m-0 text-[16px] font-extrabold text-[#0f3b30]">
              <span id="switch-outlet-title">Ganti outlet?</span>
            </h2>
            <p className="m-0 text-[13px] text-[#53756c]">
              Keranjang saat ini berisi <strong>{totalItems} item</strong> dari{" "}
              <strong>{selectedOutlet?.name ?? selectedBrand.name}</strong>. Pindah ke{" "}
              <strong>{pendingOutlet.name}</strong> akan mengosongkan keranjang. Lanjutkan?
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingOutlet(null)}
                className="min-h-11 flex-1 cursor-pointer rounded-full bg-[#f2fcf8] px-4 text-[13px] font-extrabold text-[#065844]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingOutlet;
                  setPendingOutlet(null);
                  if (setSelectedOutlet(target, true)) {
                    toast("Keranjang dikosongkan karena pindah outlet.");
                    router.push("/menu");
                  }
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
