"use client";

import React, { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { StoreShell } from "@/components/layout/StoreShell";
import { ProductCustomizer } from "@/components/features/ProductCustomizer";
import { useCart } from "@/context/CartContext";

function UbahContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit");
  const { cart, selectedBrand, updateCartItem } = useCart();

  const targetItem = cart.find((c) => c.cartItemId === editId);

  useEffect(() => {
    if (!editId || !targetItem) {
      router.replace("/cart");
    }
  }, [editId, targetItem, router]);

  if (!targetItem) return null;

  return (
    <StoreShell showFooter={false}>
      <ProductCustomizer
        item={targetItem.menuItem}
        mode="page"
        isStoreClosed={Boolean(selectedBrand.isPaused)}
        initialOptions={targetItem.selectedOptions}
        initialQuantity={targetItem.quantity}
        initialNote={targetItem.note}
        onClose={() => router.push("/cart")}
        onSubmit={(payload) => {
          updateCartItem(targetItem.cartItemId, {
            menuItem: targetItem.menuItem,
            ...payload,
          });
          toast("Perubahan pesanan disimpan.");
          router.push("/cart");
        }}
      />
    </StoreShell>
  );
}

export default function UbahPage() {
  return (
    <Suspense fallback={null}>
      <UbahContent />
    </Suspense>
  );
}
