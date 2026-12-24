"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Brand, CartItem, LocalOrder, Outlet } from "@/types/store";
import { BRANDS, OUTLETS } from "@/data/storeData";

interface CartContextValue {
  selectedBrand: Brand;
  selectedOutlet: Outlet | null;
  cart: CartItem[];
  orders: LocalOrder[];
  setSelectedBrandById: (brandId: string) => void;
  setSelectedOutlet: (outlet: Outlet | null) => void;
  addToCart: (item: Omit<CartItem, "cartItemId">) => void;
  updateCartItem: (cartItemId: string, updated: Omit<CartItem, "cartItemId">) => void;
  updateQuantity: (cartItemId: string, delta: number) => void;
  removeFromCart: (cartItemId: string) => void;
  clearCart: () => void;
  addLocalOrder: (order: LocalOrder) => void;
  updateLocalOrder: (code: string, patch: Partial<LocalOrder>) => void;
  totalItems: number;
  totalPrice: number;
  totalOfficialPrice: number;
}

const CartContext = createContext<CartContextValue | null>(null);

const STORAGE_KEY = "jasdor_state_v1";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [selectedBrand, setSelectedBrand] = useState<Brand>(BRANDS[1]);
  const [selectedOutlet, setSelectedOutlet] = useState<Outlet | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<LocalOrder[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.brandId) {
          const found = BRANDS.find((b) => b.id === parsed.brandId);
          if (found) setSelectedBrand(found);
        }
        if (parsed.outlet && typeof parsed.outlet === "object" && parsed.outlet.id) {
          setSelectedOutlet(parsed.outlet as Outlet);
        } else if (parsed.outletId) {
          const foundOutlet = OUTLETS.find((o) => o.id === parsed.outletId);
          if (foundOutlet) setSelectedOutlet(foundOutlet);
        }
        if (Array.isArray(parsed.cart)) setCart(parsed.cart);
        if (Array.isArray(parsed.orders)) setOrders(parsed.orders);
      }
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          brandId: selectedBrand.id,
          outletId: selectedOutlet?.id ?? null,
          outlet: selectedOutlet,
          cart,
          orders,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [hydrated, selectedBrand, selectedOutlet, cart, orders]);

  const setSelectedBrandById = useCallback((brandId: string) => {
    const found = BRANDS.find((b) => b.id === brandId);
    if (found) {
      setSelectedBrand(found);
      setSelectedOutlet((prev) => (prev && prev.brandId !== brandId ? null : prev));
    }
  }, []);

  const addToCart = useCallback((item: Omit<CartItem, "cartItemId">) => {
    const cartItemId = `${item.menuItem.id}-${Date.now().toString(36)}`;
    setCart((prev) => [...prev, { ...item, cartItemId }]);
  }, []);

  const updateCartItem = useCallback(
    (cartItemId: string, updated: Omit<CartItem, "cartItemId">) => {
      setCart((prev) =>
        prev.map((c) => (c.cartItemId === cartItemId ? { ...updated, cartItemId } : c))
      );
    },
    []
  );

  const updateQuantity = useCallback((cartItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.cartItemId === cartItemId ? { ...c, quantity: c.quantity + delta } : c
        )
        .filter((c) => c.quantity > 0)
    );
  }, []);

  const removeFromCart = useCallback((cartItemId: string) => {
    setCart((prev) => prev.filter((c) => c.cartItemId !== cartItemId));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const addLocalOrder = useCallback((order: LocalOrder) => {
    setOrders((prev) => [order, ...prev]);
  }, []);

  const updateLocalOrder = useCallback((code: string, patch: Partial<LocalOrder>) => {
    setOrders((prev) =>
      prev.map((o) => (o.code === code ? { ...o, ...patch } : o))
    );
  }, []);

  const totalItems = cart.reduce((acc, item) => acc + item.quantity, 0);
  const totalPrice = cart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
  const totalOfficialPrice = cart.reduce(
    (acc, item) => acc + item.unitOfficialPrice * item.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{
        selectedBrand,
        selectedOutlet,
        cart,
        orders,
        setSelectedBrandById,
        setSelectedOutlet,
        addToCart,
        updateCartItem,
        updateQuantity,
        removeFromCart,
        clearCart,
        addLocalOrder,
        updateLocalOrder,
        totalItems,
        totalPrice,
        totalOfficialPrice,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
