import React from "react";
import { STORE_INFO } from "@/data/storeData";

export function StoreShell({
  children,
  showFooter = true,
}: {
  children: React.ReactNode;
  showFooter?: boolean;
}) {
  return (
    <div className="">
      {children}
      {showFooter && (
        <footer className="mt-auto px-[18px] pb-[calc(12px+env(safe-area-inset-bottom))] pt-4 text-center text-[11px] leading-[1.6] text-[#53756c]">
          {STORE_INFO.footerText}
        </footer>
      )}
    </div>
  );
}
