import React from "react";
import { AlertTriangle, BadgePercent, Info } from "lucide-react";

interface CalloutProps {
  tone?: "info" | "warning" | "alert";
  title?: string;
  description: string;
}

export function Callout({ tone = "info", title, description }: CalloutProps) {
  const Icon =
    tone === "alert"
      ? AlertTriangle
      : tone === "warning"
        ? Info
        : BadgePercent;

  return (
    <div
      className="mx-[18px] mb-3 flex items-start gap-3 rounded-[24px] bg-yellow-200 px-4 py-3.5 shadow-[0_2px_10px_rgba(15,59,48,0.08)]"
      data-tone={tone}
    >
      <Icon
        size={18}
        className={`mt-0.5 shrink-0 ${
          tone === "alert" ? "text-[#b42318]" : "text-[#08775c]"
        }`}
      />
      <div className="text-[13px] leading-relaxed">
        {title && <p className="m-0 font-extrabold text-[#0f3b30]">{title}</p>}
        <p className="m-0 text-[#53756c]">{description}</p>
      </div>
    </div>
  );
}
