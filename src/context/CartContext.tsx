"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Brand, CartItem, LocalOrder, Outlet } from "@/types/store";
import { BRANDS, OUTLETS } from "@/data/storeData";

interface CartOwner {
  merchantId: string;
  outletId: string;
}

interface CartContextValue {
  selectedBrand: Brand;
  selectedOutlet: Outlet | null;
  cart: CartItem[];
  cartOwner: CartOwner | null;
  orders: LocalOrder[];
  setSelectedBrandById: (brandId: string, confirmCartReset?: boolean) => boolean;
  setSelectedOutlet: (outlet: Outlet | null, confirmCartReset?: boolean) => boolean;
  addToCart: (item: Omit<CartItem, "cartItemId" | "merchantId" | "outletId">) => boolean;
  updateCartItem: (cartItemId: string, updated: Omit<CartItem, "cartItemId" | "merchantId" | "outletId">) => void;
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
  const [selectedOutlet, setSelectedOutletState] = useState<Outlet | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOwner, setCartOwner] = useState<CartOwner | null>(null);
  const [orders, setOrders] = useState<LocalOrder[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        let hydratedBrandId = BRANDS[1].id;
        let hydratedOutlet: Outlet | null = null;
        if (parsed.brandId) {
          const found = BRANDS.find((b) => b.id === parsed.brandId);
          if (found) {
            setSelectedBrand(found);
            hydratedBrandId = found.id;
          }
        }
        if (
          parsed.outlet &&
          typeof parsed.outlet === "object" &&
          parsed.outlet.id &&
          parsed.outlet.brandId === hydratedBrandId
        ) {
          hydratedOutlet = parsed.outlet as Outlet;
          setSelectedOutletState(hydratedOutlet);
        } else if (parsed.outletId) {
          const foundOutlet = OUTLETS.find((o) => o.id === parsed.outletId);
          if (foundOutlet && foundOutlet.brandId === hydratedBrandId) {
            hydratedOutlet = foundOutlet;
            setSelectedOutletState(foundOutlet);
          }
        }
        if (Array.isArray(parsed.cart) && parsed.cart.length > 0) {
          const rawSavedOwner =
            parsed.cartOwner && typeof parsed.cartOwner === "object"
              ? (parsed.cartOwner as { merchantId?: string; brandId?: string; outletId?: string })
              : null;
          const savedOwner: CartOwner | null = rawSavedOwner?.outletId
            ? {
              merchantId: rawSavedOwner.merchantId ?? rawSavedOwner.brandId ?? "",
              outletId: rawSavedOwner.outletId,
            }
            : null;
          const items = parsed.cart as CartItem[];
          const allSameBrand = items.every(
            (c) => c?.menuItem?.brandId === hydratedBrandId
          );
          const ownerMatchesOutlet =
            Boolean(
              savedOwner &&
              hydratedOutlet &&
              savedOwner.merchantId === hydratedBrandId &&
              savedOwner.merchantId === hydratedOutlet.brandId &&
              savedOwner.outletId === hydratedOutlet.id
            );

          if (allSameBrand && ownerMatchesOutlet && hydratedOutlet && savedOwner) {
            const itemsMatchOwner = items.every(
              (item) =>
                (!item.merchantId || item.merchantId === savedOwner.merchantId) &&
                (!item.outletId || item.outletId === savedOwner.outletId)
            );
            if (itemsMatchOwner) {
              setCart(
                items.map((item) => ({
                  ...item,
                  merchantId: savedOwner.merchantId,
                  outletId: savedOwner.outletId,
                }))
              );
              setCartOwner(savedOwner);
            } else {
              setCart([]);
              setCartOwner(null);
            }
          } else {
            // Drop mixed/stale cart items on reload so one cart belongs to one outlet
            setCart([]);
            setCartOwner(null);
          }
        }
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
          cartOwner,
          cart,
          orders,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [hydrated, selectedBrand, selectedOutlet, cartOwner, cart, orders]);

  useEffect(() => {
    if (cart.length === 0 && cartOwner) setCartOwner(null);
  }, [cart.length, cartOwner]);

  const setSelectedBrandById = useCallback(
    (brandId: string, confirmCartReset = false) => {
      const found = BRANDS.find((b) => b.id === brandId);
      if (!found) return false;
      const resetRequired = cart.length > 0 && cartOwner?.merchantId !== brandId;
      if (resetRequired && !confirmCartReset) return false;
      if (resetRequired) {
        setCart([]);
        setCartOwner(null);
      }
      setSelectedBrand(found);
      setSelectedOutletState((prev) => (prev && prev.brandId !== brandId ? null : prev));
      return true;
    },
    [cart, cartOwner]
  );

  const setSelectedOutlet = useCallback(
    (outlet: Outlet | null, confirmCartReset = false) => {
      const brand = outlet
        ? BRANDS.find((candidate) => candidate.id === outlet.brandId)
        : null;
      if (outlet && !brand) return false;
      const resetRequired =
        cart.length > 0 &&
        (!outlet ||
          cartOwner?.outletId !== outlet.id ||
          cartOwner?.merchantId !== outlet.brandId);
      if (resetRequired && !confirmCartReset) return false;
      if (resetRequired) {
        setCart([]);
        setCartOwner(null);
      }
      if (brand) setSelectedBrand(brand);
      setSelectedOutletState(outlet);
      return true;
    },
    [cart, cartOwner]
  );

  const addToCart = useCallback(
    (item: Omit<CartItem, "cartItemId" | "merchantId" | "outletId">) => {
      const itemBrandId = item.menuItem.brandId;
      const targetOutletId = selectedOutlet?.id;
      if (
        !selectedOutlet ||
        selectedBrand.id !== itemBrandId ||
        selectedOutlet.brandId !== itemBrandId ||
        !targetOutletId
      ) {
        return false;
      }
      if (
        cart.length > 0 &&
        (cartOwner?.merchantId !== itemBrandId || cartOwner.outletId !== targetOutletId ||
          cart.some((existing) =>
            existing.merchantId !== itemBrandId ||
            existing.outletId !== targetOutletId ||
            existing.menuItem.brandId !== itemBrandId
          ))
      ) {
        return false;
      }
      const cartItemId = `${item.menuItem.id}-${Date.now().toString(36)}`;
      setCart((prev) => [...prev, { ...item, cartItemId, merchantId: itemBrandId, outletId: targetOutletId }]);
      setCartOwner({ merchantId: itemBrandId, outletId: targetOutletId });
      return true;
    },
    [cart, cartOwner, selectedBrand.id, selectedOutlet]
  );

  const updateCartItem = useCallback(
    (cartItemId: string, updated: Omit<CartItem, "cartItemId" | "merchantId" | "outletId">) => {
      setCart((prev) =>
        prev.map((c) =>
          c.cartItemId === cartItemId
            ? { ...updated, cartItemId, merchantId: c.merchantId, outletId: c.outletId }
            : c
        )
      );
    },
    []
  );

  const updateQuantity = useCallback((cartItemId: string, delta: number) => {
    setCart((prev) => {
      const next = prev
        .map((c) =>
          c.cartItemId === cartItemId ? { ...c, quantity: c.quantity + delta } : c
        )
        .filter((c) => c.quantity > 0);
      return next;
    });
  }, []);

  const removeFromCart = useCallback((cartItemId: string) => {
    setCart((prev) => {
      const next = prev.filter((c) => c.cartItemId !== cartItemId);
      return next;
    });
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setCartOwner(null);
  }, []);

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
        cartOwner,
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
