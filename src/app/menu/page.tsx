"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CreditCardCheckIcon, CreditCardMinus, Search, ShoppingBag, X } from "lucide-react";
import { toast } from "sonner";
import { StoreShell } from "@/components/layout/StoreShell";
import { Headbar } from "@/components/layout/Headbar";
import { Callout } from "@/components/ui/Callout";
import { MenuImage } from "@/components/ui/MenuImage";
import CartButton from "@/components/ui/CartButton";
import { ProductCustomizer } from "@/components/features/ProductCustomizer";
import { MENU_ITEMS } from "@/data/storeData";
import { useCart } from "@/context/CartContext";
import { formatRupiah } from "@/lib/format";
import { fetchOutletMenu, fetchProductDetail } from "@/lib/kopsuClient";
import { MenuItem } from "@/types/store";

const displayFont = { fontFamily: 'var(--font-jasdor-manis-display), "Fredoka", system-ui, sans-serif' };

export default function MenuPage() {
  const router = useRouter();
  const {
    selectedBrand,
    selectedOutlet,
    cart,
    addToCart,
    totalItems,
    totalPrice,
  } = useCart();

  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("Semua");
  const [slideDirection, setSlideDirection] = useState<"left" | "right">("left"); const [menuItems, setMenuItems] = useState<MenuItem[]>(() =>
    MENU_ITEMS.filter((m) => m.brandId === selectedBrand.id)
  );
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [dataSource, setDataSource] = useState<"api" | "local">("local");
  const [activeItem, setActiveItem] = useState<MenuItem | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    if (!selectedOutlet) {
      router.replace("/outlet");
      return;
    }

    let cancelled = false;
    async function loadMenu() {
      setLoadingMenu(true);
      try {
        if (selectedOutlet?.source === "api") {
          const liveMenu = await fetchOutletMenu(selectedBrand.id, selectedOutlet.id);
          if (!cancelled && liveMenu.length > 0) {
            setMenuItems(liveMenu);
            setDataSource("api");
            setActiveCategory("Semua");
            return;
          }
        }
        if (!cancelled) {
          setMenuItems(MENU_ITEMS.filter((m) => m.brandId === selectedBrand.id));
          setDataSource("local");
        }
      } catch {
        if (!cancelled) {
          setMenuItems(MENU_ITEMS.filter((m) => m.brandId === selectedBrand.id));
          setDataSource("local");
        }
      } finally {
        if (!cancelled) setLoadingMenu(false);
      }
    }

    loadMenu();
    return () => {
      cancelled = true;
    };
  }, [selectedBrand.id, selectedOutlet, router]);

  const categories = useMemo(() => {
    const cats = Array.from(new Set(menuItems.map((m) => m.category)));
    return ["Semua", ...cats];
  }, [menuItems]);

  const filteredMenu = useMemo(() => {
    return menuItems.filter((m) => {
      const matchCat = activeCategory === "Semua" || m.category === activeCategory;
      const matchQuery = m.name.toLowerCase().includes(query.toLowerCase());
      return matchCat && matchQuery;
    });
  }, [menuItems, activeCategory, query]);

  const handleOpenItem = async (item: MenuItem) => {
    setActiveItem(item);
    if (item.source === "api" && selectedOutlet) {
      setLoadingDetail(true);
      try {
        const detailed = await fetchProductDetail(
          selectedBrand.id,
          selectedOutlet.id,
          item.id,
          item
        );
        setActiveItem((prev) => (prev?.id === item.id ? detailed : prev));
      } catch {
        toast("Gagal memuat detail opsi menu.");
      } finally {
        setLoadingDetail(false);
      }
    }
  };

  if (!selectedOutlet) return null;

  return (
    <StoreShell showFooter={totalItems === 0}>
      <Headbar
        backHref="/outlet"
        kicker={`${selectedBrand.name}${dataSource === "api" ? " · Live API" : ""}`}
        title={selectedOutlet.name}
        rightSlot={
          <div className="flex gap-3">
            <Link
              href="/outlet"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-4 py-[11px] text-[12px] font-extrabold text-[#0f3b30] no-underline shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition hover:bg-[#08775c]/[0.06]"
            >
              Ganti
            </Link>
            <CartButton />
          </div>
        }
      >
        <div className="px-[18px] pb-2">
          <div className="relative">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#53756c]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari menu..."
              className="min-h-12 w-full rounded-full border-[1.5px] border-[#e4f4ef] bg-white py-[11px] pl-10 pr-16 text-[16px] font-semibold leading-normal text-[#0f3b30] shadow-[0_2px_10px_rgba(15,59,48,0.08)] outline-none focus:border-[#08775c]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-3 top-1/2 inline-flex -translate-y-1/2 cursor-pointer items-center gap-1 rounded-full bg-[#dbefe8] px-2.5 py-1 text-[11px] font-bold text-[#0f3b30]"
              >
                <X size={12} /> Hapus
              </button>
            )}
          </div>
        </div>

        <div
          role="tablist"
          className="flex gap-2 overflow-x-auto px-[18px] pb-3 pt-1"
        >
          {categories.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => {
                  const oldIndex = categories.indexOf(activeCategory);
                  const newIndex = categories.indexOf(cat);

                  setSlideDirection(newIndex > oldIndex ? "left" : "right");
                  setActiveCategory(cat);
                }}
                className={`shrink-0 cursor-pointer rounded-full px-4 py-1.5 text-[12px] font-extrabold transition-all duration-300 ease-in-out ${active
                  ? "bg-[#08775c] text-white"
                  : "bg-white text-[#53756c] shadow-xs"
                  }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </Headbar>

      {selectedBrand.isPaused && selectedBrand.notice && (
        <div className="pt-3">
          <Callout
            tone="alert"
            title={`${selectedBrand.name} sementara tutup`}
            description={selectedBrand.notice}
          />
        </div>
      )}

      <div
        key={activeCategory}
        className={`grid grid-cols-2 gap-3 px-[18px] py-3 pb-24 md:grid-cols-4 lg:grid-cols-5 ${slideDirection === "left"
          ? "category-slide-in-left"
          : "category-slide-in-right"
          }`}
      >        {loadingMenu
        ? Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="h-56 animate-pulse rounded-[20px] bg-white p-2.5 shadow-[0_2px_10px_rgba(15,59,48,0.08)]"
          />
        ))
        : filteredMenu.map((item) => {
          const inCartQty = cart
            .filter((c) => c.menuItem.id === item.id)
            .reduce((sum, c) => sum + c.quantity, 0);

          return (
            <button
              key={`${item.category}-${item.id}`}
              type="button"
              disabled={item.soldOut}
              onClick={() => handleOpenItem(item)}
              className={`flex flex-col rounded-[20px] p-2.5 text-left shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition ${inCartQty > 0 ? "bg-[#d6f5e9]" : "bg-white"
                } ${item.soldOut
                  ? "cursor-not-allowed opacity-55"
                  : "cursor-pointer hover:brightness-98 active:scale-[0.98]"
                }`}
            >
              <div className="relative grid aspect-square w-full place-items-center overflow-hidden rounded-[14px] bg-[#f2fcf8]">
                <MenuImage
                  brandId={item.brandId}
                  name={item.name}
                  src={item.image}
                  className="h-full w-full object-cover"
                  iconSize={32}
                />
                {item.isBundle && (
                  <span className="absolute left-2 top-2 rounded-full bg-[#0f3b30] px-2 py-0.5 text-[9px] font-extrabold text-white">
                    PAKET
                  </span>
                )}
                {item.soldOut && (
                  <span className="absolute right-2 top-2 rounded-full bg-red-100 px-2 py-0.5 text-[9px] font-extrabold text-[#b42318]">
                    Habis
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-1 flex-col justify-between">
                <div
                  className="min-h-[31px] text-[13px] font-semibold leading-tight text-[#0f3b30]"
                  style={displayFont}
                >
                  {item.name}
                </div>
                <div className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="text-[13px] font-extrabold text-[#08775c]">
                    {formatRupiah(item.price)}
                  </span>
                  {item.officialPrice > item.price && (
                    <span className="text-[10px] text-[#53756c] line-through">
                      {formatRupiah(item.officialPrice)}
                    </span>
                  )}
                </div>
                {inCartQty > 0 && (
                  <div className="mt-1 text-[10px] font-extrabold text-[#065844]">
                    {inCartQty} di keranjang
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {totalItems > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-between gap-3 bg-white px-[18px] pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 shadow-[0_-6px_20px_rgba(15,59,48,0.06)] md:bottom-4 md:left-auto md:right-4 md:w-[min(420px,calc(100%-32px))] md:rounded-[24px] md:shadow-[0_10px_30px_rgba(15,59,48,0.25)]">
          <div>
            <span className="block text-[11px] font-bold text-[#53756c]">
              {totalItems} item · perkiraan
            </span>
            <span
              className="text-[19px] font-semibold text-[#0f3b30]"
              style={displayFont}
            >
              {formatRupiah(totalPrice)}
            </span>
          </div>
          <Link
            href="/cart"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#08775c] px-4 py-[11px] text-[14px] font-extrabold text-white no-underline shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition hover:bg-[#07664f] active:scale-[0.97]"
          >
            Lanjut Pembayaran
            <CreditCardCheckIcon size={16} />
          </Link>
        </div>
      )}

      {activeItem && (
        <ProductCustomizer
          key={`${activeItem.id}-${activeItem.optionGroups.length}`}
          item={activeItem}
          mode="modal"
          loadingOptions={loadingDetail}
          isStoreClosed={Boolean(selectedBrand.isPaused)}
          onClose={() => {
            setActiveItem(null);
            setLoadingDetail(false);
          }}
          onSubmit={(payload) => {
            const added = addToCart({
              menuItem: activeItem,
              ...payload,
            });
            setActiveItem(null);
            toast(
              added
                ? "Ditambahkan ke keranjang."
                : "Menu tidak ditambahkan karena outlet atau merchant keranjang berbeda. Pilih outlet yang sesuai terlebih dahulu."
            );
          }}
        />
      )}
      <style>
        {`/* Slide transition kategori ke kanan */
@keyframes slideInLeft {
  from {
    opacity: 0;
    transform: translateX(35px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

/* Slide transition kategori ke kiri */
@keyframes slideInRight {
  from {
    opacity: 0;
    transform: translateX(-35px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

.category-slide-in-left {
  animation: slideInLeft 350ms ease-in-out;
}

.category-slide-in-right {
  animation: slideInRight 350ms ease-in-out;
}`}
      </style>
    </StoreShell>
  );
}
