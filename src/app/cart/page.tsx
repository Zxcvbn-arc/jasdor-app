"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, MapPin, Plus, ShoppingCart, Trash, Trash2Icon } from "lucide-react";
import { StoreShell } from "@/components/layout/StoreShell";
import { Headbar } from "@/components/layout/Headbar";
import { Callout } from "@/components/ui/Callout";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { MenuImage } from "@/components/ui/MenuImage";
import { useCart } from "@/context/CartContext";
import { formatRupiah } from "@/lib/format";

const displayFont = { fontFamily: 'var(--font-jasdor-manis-display), "Fredoka", system-ui, sans-serif' };

export default function CartPage() {
  const {
    selectedOutlet,
    cart,
    updateQuantity,
    removeFromCart,
    clearCart,
    totalItems,
    totalPrice,
    totalOfficialPrice,
    orders
  } = useCart();

  return (
    <StoreShell showFooter={cart.length === 0}>
      <Headbar
        backHref={selectedOutlet ? "/menu" : "/outlet"}
        kicker="Pesanan kamu"
        title="Keranjang"
        rightSlot={
          <Link
            href="/pesanan"
            className="flex relative rounded-md p-3 transition items-center justify-center bg-[#0c6950] hover:bg-[#08775c]/[0.9]"
          >
            {orders.length > 0 && (
              <div className="absolute justify-center items-center flex font-bold text-[#ededed] -left-3 text-lg -top-2 w-6 h-6 bg-[#cf5f43] p-2 rounded-full">
                {orders.length}
              </div>
            )}
            <p className="text-white">

              Pesanan Saya
            </p>
          </Link>
        }
      >


      </Headbar>

      {cart.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
          <p className="text-[20px] font-semibold text-[#0f3b30]" style={displayFont}>
            Keranjangmu masih kosong
          </p>
          <p className="mt-1 text-[13px] text-[#53756c]">
            Pilih outlet dan menu favoritmu terlebih dahulu.
          </p>
          <Link
            href={selectedOutlet ? "/menu" : "/outlet"}
            className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#08775c] px-4 py-[11px] text-[14px] font-extrabold text-white no-underline shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition hover:bg-[#07664f] active:scale-[0.97]"
          >
            {selectedOutlet ? "Lihat menu" : "Pilih outlet"}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 px-[18px] py-3 pb-24 md:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] md:items-start md:pb-6">
          <div className="space-y-3">
            {selectedOutlet && (
              <div className="flex items-center justify-between gap-3 rounded-[20px] bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
                <div className="min-w-0">
                  <span className="mb-0.5 block text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#065844]">
                    AMBIL DI
                  </span>
                  <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#0f3b30]">
                    <MapPin size={14} className="shrink-0 text-[#08775c]" />
                    <span className="truncate">{selectedOutlet.name}</span>
                  </div>
                </div>
                <Link
                  href="/outlet"
                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-4 py-[11px] text-[12px] font-extrabold text-[#0f3b30] no-underline shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition hover:bg-[#08775c]/[0.06]"
                >
                  Ubah
                </Link>
              </div>
            )}

            {cart.map((item) => {
              const optionSummary = Object.entries(item.selectedOptions)
                .flatMap(([groupId, choiceIds]) => {
                  const group = item.menuItem.optionGroups.find((g) => g.id === groupId);
                  return choiceIds.map(
                    (cid) => group?.choices.find((c) => c.id === cid)?.label ?? cid
                  );
                })
                .join(", ");

              return (
                <div
                  key={item.cartItemId}
                  className="flex items-start justify-between gap-3 rounded-[20px] bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)]"
                >
                  <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-[12px] bg-[#f2fcf8]">
                    <MenuImage
                      brandId={item.menuItem.brandId}
                      name={item.menuItem.name}
                      src={item.menuItem.image}
                      className="h-full w-full object-cover"
                      iconSize={22}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="m-0 text-[15px] font-semibold text-[#0f3b30]" style={displayFont}>
                      {item.menuItem.name}
                    </h2>
                    {optionSummary && (
                      <p className="m-0 mt-0.5 text-[12px] text-[#53756c]">
                        {optionSummary}
                      </p>
                    )}
                    {item.note && (
                      <p className="m-0 mt-0.5 text-[11px] italic text-[#77948c]">
                        Catatan: {item.note}
                      </p>
                    )}
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-[14px] font-extrabold text-[#08775c]">
                        {formatRupiah(item.unitPrice * item.quantity)}
                      </span>
                      <span className="text-[11px] text-[#53756c] line-through">
                        {formatRupiah(item.unitOfficialPrice * item.quantity)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <QuantityStepper
                      quantity={item.quantity}
                      onIncrement={() => updateQuantity(item.cartItemId, 1)}
                      onDecrement={() => updateQuantity(item.cartItemId, -1)}
                      onRemove={() => removeFromCart(item.cartItemId)}
                    />
                    <Link
                      href={`/ubah?edit=${encodeURIComponent(item.cartItemId)}&from=cart`}
                      className="text-[12px] font-extrabold text-[#08775c] hover:underline"
                    >
                      Ubah
                    </Link>
                  </div>
                </div>
              );
            })}


            <div className="grid grid-cols-5 gap-2">
              <button onClick={clearCart} className="ml-2 col-span-2 flex items-center justify-center bg-red-400 rounded-full text-[12px] font-extrabold text-[#ffff] hover:bg-red-400/[0.5] transition ease-in-out duration-200 cursor-pointer">
                <Trash2Icon
                  size={20}
                  className="text-[#ffff] hover:text-[#08775c]"
                /> Hapus Semua
              </button>
              <Link
                href="/menu"
                className="inline-flex col-span-3 col-start-3 min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#08775c] px-4 py-[11px] text-[14px] font-extrabold text-[#ffff] no-underline shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition hover:bg-[#08775c]/[0.6] active:scale-[0.97]"
              >
                <Plus size={16} />
                Tambah menu lagi
              </Link>
            </div>
          </div>

          <aside className="space-y-3 md:sticky md:top-[84px]">
            <Callout
              tone="info"
              title="Bayar lewat WhatsApp"
              description="Pembayaran dan konfirmasi pesanan dilakukan langsung di chat WhatsApp dengan jasdor."
            />
          </aside>
        </div>
      )}

      {cart.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-30 flex flex-col gap-3 bg-white px-[18px] pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 shadow-[0_-6px_20px_rgba(15,59,48,0.06)]">
          <div className="space-y-2.5 rounded-[24px] bg-white text-[13px]">
            <div className="flex justify-between text-[#53756c]">
              <span>{totalItems} item</span>
              <span>{formatRupiah(totalPrice)}</span>
            </div>
            <div className="flex justify-between text-[#53756c]">
              <span>Biaya layanan</span>
              <span className="font-bold text-[#08775c]">Termasuk</span>
            </div>
            <div className="flex justify-between text-[#53756c]">
              <span>Harga resmi outlet</span>
              <span className="line-through">{formatRupiah(totalOfficialPrice)}</span>
            </div>
            <div className="flex justify-between border-t border-[#dbefe8] pt-2.5 text-[16px] font-extrabold text-[#0f3b30]">
              <span>Total bayar</span>
              <span className="text-[19px]" style={displayFont}>
                {formatRupiah(totalPrice)}
              </span>
            </div>
          </div>

          <div className="flex justify-between gap-3">
            <div>
              <span className="block text-[11px] font-bold text-[#53756c]">
                Total bayar
              </span>
              <span className="text-[19px] font-semibold text-[#0f3b30]" style={displayFont}>
                {formatRupiah(totalPrice)}
              </span>
            </div>
            <Link
              href="/kirim"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#08775c] px-4 py-[11px] text-[14px] font-extrabold text-white no-underline shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition hover:bg-[#07664f] active:scale-[0.97]"
            >
              Lanjut kirim pesanan
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      )}
    </StoreShell>
  );
}
