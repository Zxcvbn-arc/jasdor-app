"use client";

import React from "react";
import { Minus, Plus, Trash2 } from "lucide-react";

interface QuantityStepperProps {
  quantity: number;
  onIncrement: () => void;
  onDecrement: () => void;
  onRemove?: () => void;
  min?: number;
}

export function QuantityStepper({
  quantity,
  onIncrement,
  onDecrement,
  onRemove,
  min = 1,
}: QuantityStepperProps) {
  const showTrash = quantity <= min && onRemove;

  return (
    <div className="inline-flex items-center gap-2 rounded-full bg-[var(--j-surface)] p-1">
      <button
        type="button"
        onClick={showTrash ? onRemove : onDecrement}
        className="grid h-8 cursor-pointer w-8 place-items-center rounded-full bg-white text-[var(--j-text)] shadow-sm transition active:scale-95"
        aria-label={showTrash ? "Hapus item" : "Kurangi jumlah"}
      >
        {showTrash ? <Trash2 size={14} /> : <Minus size={14} />}
      </button>
      <span className="min-w-[20px] text-center text-[13px] font-extrabold">
        {quantity}
      </span>
      <button
        type="button"
        onClick={onIncrement}
        className="grid h-8 cursor-pointer w-8 place-items-center rounded-full bg-white text-[var(--j-text)] shadow-sm transition active:scale-95"
        aria-label="Tambah jumlah"
      >
        <Plus size={14} />
      </button>
    </div>
  );
}
