"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { MenuItem } from "@/types/store";
import { formatRupiah } from "@/lib/format";
import { calculateKopsuUnitPrice, isOptionGroupVisible } from "@/lib/kopsu";
import { fixSelection, hasVariant, selectionUpTo } from "@/lib/kopsuOptions";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { MenuImage } from "@/components/ui/MenuImage";

interface ProductCustomizerProps {
  item: MenuItem;
  mode: "modal" | "page";
  isStoreClosed?: boolean;
  loadingOptions?: boolean;
  initialOptions?: Record<string, string[]>;
  initialQuantity?: number;
  initialNote?: string;
  onClose: () => void;
  onSubmit: (payload: {
    selectedOptions: Record<string, string[]>;
    quantity: number;
    note: string;
    unitPrice: number;
    unitOfficialPrice: number;
  }) => void;
}

export function ProductCustomizer({
  item,
  mode,
  isStoreClosed = false,
  loadingOptions = false,
  initialOptions,
  initialQuantity = 1,
  initialNote = "",
  onClose,
  onSubmit,
}: ProductCustomizerProps) {
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>(() => {
    if (initialOptions) return initialOptions;
    const defaults: Record<string, string[]> = {};
    for (const group of item.optionGroups) {
      if (group.type === "radio" && group.required) {
        const preferred = group.defaultChoiceId
          ? group.choices.find((c) => c.id === group.defaultChoiceId && !c.soldOut)
          : undefined;
        const firstAvailable = preferred ?? group.choices.find((c) => !c.soldOut);
        if (firstAvailable) defaults[group.id] = [firstAvailable.id];
      } else {
        defaults[group.id] = [];
      }
    }
    return defaults;
  });

  const [quantity, setQuantity] = useState(initialQuantity);
  const [note, setNote] = useState(initialNote);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const visibleGroups = useMemo(
    () => item.optionGroups.filter((g) => isOptionGroupVisible(g, selectedOptions)),
    [item.optionGroups, selectedOptions]
  );

  const unitPrice = useMemo(() => {
    if (item.variants && item.variants.length > 0) {
      return calculateKopsuUnitPrice(item, selectedOptions);
    }
    return calculateKopsuUnitPrice(item, selectedOptions);
  }, [item, selectedOptions]);

  const visibleSelection = Object.fromEntries(
    visibleGroups.map((g) => [g.id, selectedOptions[g.id] ?? []])
  );
  const unavailable = item.soldOut || !hasVariant(item, visibleSelection);
  const priceDeltaFromBase = unitPrice - item.price;
  const unitOfficialPrice = Math.max(unitPrice, item.officialPrice + priceDeltaFromBase);
  const totalPrice = unitPrice * quantity;

  const handleToggleChoice = (
    groupId: string,
    choiceId: string,
    type: "radio" | "checkbox",
    maxSelect?: number
  ) => {
    setSelectedOptions((prev) => {
      const current = prev[groupId] ?? [];
      if (type === "radio") {
        return fixSelection(item, { ...prev, [groupId]: [choiceId] });
      }
      if (current.includes(choiceId)) {
        return { ...prev, [groupId]: current.filter((id) => id !== choiceId) };
      }
      if (maxSelect && current.length >= maxSelect) {
        return prev;
      }
      return { ...prev, [groupId]: [...current, choiceId] };
    });
  };

  const content = (
    <div className="flex min-h-[90vh] w-full  flex-col overflow-hidden rounded-[24px] bg-[#f2fcf8] shadow-2xl lg:grid lg:max-w-[920px] lg:grid-cols-[340px_1fr]">
      {/* Left Hero */}
      <div className="flex flex-col justify-between  p-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full bg-white text-[#0f3b30] shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition hover:bg-[#08775c]/[0.06]"
            aria-label="Tutup"
          >
            <X size={18} />
          </button>
          <span className="block text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#065844]">
            {mode === "page" ? "UBAH PESANAN" : "TAMBAH KE KERANJANG"}
          </span>
        </div>
        <div className="my-5 grid h-72 place-items-center overflow-hidden rounded-[18px] bg-white shadow-sm">
          <MenuImage
            brandId={item.brandId}
            name={item.name}
            src={item.image}
            className="h-full w-full object-cover"
            iconSize={52}
          />
        </div>
        <div>
          <h2
            className="m-0 text-[20px] font-semibold text-[#0f3b30]"
            style={{ fontFamily: 'var(--font-jasdor-manis-display), "Fredoka", system-ui, sans-serif' }}
          >
            {item.name}
          </h2>
          {item.description && (
            <p className="mt-1 text-[12px] leading-snug text-[#53756c]">
              {item.description}
            </p>
          )}
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-[16px] font-extrabold text-[#08775c]">
              {formatRupiah(unitPrice)}
            </span>
            {unitOfficialPrice > unitPrice && (
              <span className="text-[12px] text-[#53756c] line-through">
                {formatRupiah(unitOfficialPrice)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Right Options */}
      <div className="flex max-h-[90vh] flex-1 flex-col overflow-y-auto p-5">
        <div className="space-y-4">
          {loadingOptions ? (
            <div className="space-y-3 rounded-[18px] bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
              <div className="h-4 w-1/3 animate-pulse rounded-full bg-[#dbefe8]" />
              <div className="flex gap-2">
                <div className="h-9 w-24 animate-pulse rounded-full bg-[#dbefe8]" />
                <div className="h-9 w-24 animate-pulse rounded-full bg-[#dbefe8]" />
              </div>
            </div>
          ) : (
            visibleGroups.map((group) => {
              const isCollapsed = group.collapsible && !openGroups[group.id];
              const chosen = selectedOptions[group.id] ?? [];

              return (
                <div
                  key={group.id}
                  className="rounded-[18px] bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      group.collapsible &&
                      setOpenGroups((p) => ({ ...p, [group.id]: !p[group.id] }))
                    }
                    className="flex w-full items-center justify-between text-left"
                  >
                    <div>
                      <span className="block text-[14px] font-extrabold text-[#0f3b30]">
                        {group.title}
                      </span>
                      <span className="text-[11px] text-[#53756c]">
                        {group.required
                          ? "wajib · pilih 1"
                          : `opsional${group.maxSelect ? ` · maksimal ${group.maxSelect}` : ""}`}
                      </span>
                    </div>
                    {group.collapsible && (
                      <ChevronDown
                        size={16}
                        className={`transition-transform ${isCollapsed ? "" : "rotate-180"}`}
                      />
                    )}
                  </button>

                  {!isCollapsed && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {group.choices.map((choice) => {
                        const active = chosen.includes(choice.id);
                        const disabled =
                          choice.soldOut ||
                          !hasVariant(item, selectionUpTo(item, selectedOptions, group.id, choice.id));
                        return (
                          <button
                            key={choice.id}
                            type="button"
                            disabled={disabled}
                            onClick={() =>
                              handleToggleChoice(
                                group.id,
                                choice.id,
                                group.type,
                                group.maxSelect
                              )
                            }
                            className={`rounded-full border px-3.5 py-2 text-[12px] font-bold transition ${
                              active
                                ? "border-[#08775c] bg-[#08775c] text-white"
                                : "border-[#e4f4ef] bg-[#f2fcf8] text-[#0f3b30]"
                            } ${disabled ? "cursor-not-allowed opacity-45 line-through" : ""}`}
                          >
                            {choice.label}
                            {choice.priceDelta > 0 && ` (+${formatRupiah(choice.priceDelta)})`}
                            {choice.soldOut && " · Habis"}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}

          <div className="rounded-[18px] bg-white p-4 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
            <label
              htmlFor="customizer-note"
              className="mb-2 block text-[13px] font-extrabold text-[#0f3b30]"
            >
              Catatan (opsional)
            </label>
            <input
              id="customizer-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: es dikit aja"
              className="min-h-12 w-full rounded-full border-[1.5px] border-[#e4f4ef] bg-white px-3.5 py-[11px] text-[16px] font-semibold leading-normal text-[#0f3b30] shadow-[0_2px_10px_rgba(15,59,48,0.08)] outline-none focus:border-[#08775c]"
            />
          </div>
        </div>

        <div className="flex bottom-0 mt-auto items-center justify-between gap-3 border-t border-[#dbefe8] pt-4">
          <QuantityStepper
            quantity={quantity}
            onIncrement={() => setQuantity((q) => q + 1)}
            onDecrement={() => setQuantity((q) => Math.max(1, q - 1))}
          />
          <button
            type="button"
            disabled={isStoreClosed || loadingOptions || unavailable}
            onClick={() =>
              onSubmit({
                selectedOptions: visibleSelection,
                quantity,
                note,
                unitPrice,
                unitOfficialPrice,
              })
            }
            className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#08775c] px-4 py-[11px] text-[14px] font-extrabold text-white shadow-[0_2px_10px_rgba(15,59,48,0.08)] transition hover:bg-[#07664f] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {isStoreClosed
              ? "Toko lagi tutup"
              : loadingOptions
              ? "Memuat opsi..."
              : unavailable
              ? "Tidak tersedia"
              : `${mode === "page" ? "Simpan" : "Tambah"} · ${formatRupiah(totalPrice)}`}
          </button>
        </div>
      </div>
    </div>
  );

  if (mode === "page") {
    return <div className="p-4">{content}</div>;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-xs"
    >
      {content}
    </div>
  );
}