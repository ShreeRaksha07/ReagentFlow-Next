"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Home } from "lucide-react";
import { useInventory } from "@/lib/store/inventory-context";
import { useLanguage } from "@/lib/i18n/language-context";
import { TranslationKey } from "@/lib/i18n/translations";

const SEGMENT_LABELS: Record<string, TranslationKey> = {
  dashboard: "nav.dashboard",
  chemicals: "nav.chemicals",
  batches: "nav.batches",
  stock: "nav.stock",
  suppliers: "nav.suppliers",
  alerts: "nav.alerts",
  reports: "nav.reports",
  employees: "nav.employees",
  audit: "nav.audit",
  documents: "nav.documents",
  settings: "nav.settings",
};

export function Breadcrumbs() {
  const pathname = usePathname();
  const { chemicals, batches, suppliers } = useInventory();
  const { t } = useLanguage();

  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0 || segments[0] === "dashboard") {
    return null;
  }

  const resolveLabel = (seg: string, index: number): string => {
    if (SEGMENT_LABELS[seg]) return t(SEGMENT_LABELS[seg]);
    const parent = segments[index - 1];
    if (parent === "chemicals") {
      const chem = chemicals.find((c) => c.id === seg);
      return chem ? `${chem.code} — ${chem.name}` : seg;
    }
    if (parent === "batches") {
      const batch = batches.find((b) => b.id === seg);
      return batch ? `Batch ${batch.batchNumber}` : seg;
    }
    if (parent === "suppliers") {
      const sup = suppliers.find((s) => s.id === seg);
      return sup ? sup.name : seg;
    }
    return seg;
  };

  return (
    <nav aria-label="Breadcrumb" className="mb-4 no-print">
      <ol className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
        <li>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-[#0f2942]"
          >
            <Home className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("nav.dashboard")}</span>
          </Link>
        </li>
        {segments.map((seg, idx) => {
          const href = "/" + segments.slice(0, idx + 1).join("/");
          const isLast = idx === segments.length - 1;
          const label = resolveLabel(seg, idx);
          return (
            <li key={href} className="flex items-center gap-1.5">
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {isLast ? (
                <span
                  aria-current="page"
                  className="max-w-[240px] truncate font-semibold text-slate-900 sm:max-w-md"
                >
                  {label}
                </span>
              ) : (
                <Link
                  href={href}
                  className="font-medium text-slate-600 hover:text-[#0f2942]"
                >
                  {label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
