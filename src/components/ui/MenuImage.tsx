"use client";

import React, { useState } from "react";
import { Coffee } from "lucide-react";
import { resolveMenuImage } from "@/lib/menuImageResolver";

interface MenuImageProps {
  brandId: string;
  name: string;
  src?: string | null;
  className?: string;
  iconSize?: number;
}

export function MenuImage({
  brandId,
  name,
  src,
  className = "h-full w-full object-cover",
  iconSize = 32,
}: MenuImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const resolved = resolveMenuImage(brandId, name, src);

  if (!resolved || failedSrc === resolved) {
    return <Coffee size={iconSize} className="text-[#08775c]" />;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={resolved}
      alt={name}
      loading="lazy"
      onError={() => setFailedSrc(resolved)}
      className={className}
    />
  );
}
