import React from "react";
import Image from "next/image";
import { cn } from "@/lib/utils/cn";

export function Brand({
  compact = false,
  inverse = false,
  className,
}: {
  compact?: boolean;
  inverse?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white",
          inverse
            ? "border-white/20"
            : "border-[#0f2942]/10"
        )}
      >
        <Image
          src="/sakthi-poultry.jpeg"
          alt="Sakthi Poultry logo"
          width={44}
          height={44}
          className="h-full w-full object-contain"
          priority
        />
      </div>
      {!compact && (
        <div className="min-w-0 leading-tight">
          <p
            className={cn(
              "truncate text-sm font-bold tracking-tight",
              inverse ? "text-white" : "text-[#0f2942]"
            )}
          >
            SAKTHI POULTRY
          </p>
          <p
            className={cn(
              "truncate text-[10px] font-medium",
              inverse ? "text-slate-300" : "text-slate-500"
            )}
          >
            Chemical Inventory Management System
          </p>
        </div>
      )}
    </div>
  );
}
