"use client";

import React from "react";
import { Languages } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils/cn";

export function LanguageSelector({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const { language, setLanguage, t } = useLanguage();

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5",
        className
      )}
      aria-label={t("common.language")}
    >
      <Languages className="ml-1.5 h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
      <button
        type="button"
        onClick={() => setLanguage("en")}
        aria-pressed={language === "en"}
        className={cn(
          "rounded px-2 py-1 text-[11px] font-semibold transition-colors",
          language === "en"
            ? "bg-[#0f2942] text-white"
            : "text-slate-600 hover:bg-slate-100"
        )}
      >
        {compact ? "EN" : t("common.english")}
      </button>
      <button
        type="button"
        onClick={() => setLanguage("ta")}
        aria-pressed={language === "ta"}
        className={cn(
          "rounded px-2 py-1 text-[11px] font-semibold transition-colors",
          language === "ta"
            ? "bg-[#0f2942] text-white"
            : "text-slate-600 hover:bg-slate-100"
        )}
      >
        {compact ? "தமிழ்" : t("common.tamil")}
      </button>
    </div>
  );
}
