"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Database } from "lucide-react";
import { useInventory } from "@/lib/store/inventory-context";
import { getTodayIso } from "@/lib/utils/date";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { Breadcrumbs } from "./breadcrumbs";
import { useLanguage } from "@/lib/i18n/language-context";

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { isHydrated, isMockMode, currentUser } = useInventory();
  const { t } = useLanguage();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (isHydrated && !currentUser) {
      router.replace("/login");
    }
  }, [isHydrated, currentUser, router]);

  if (!isHydrated || !currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#0f2942] border-t-transparent" />
          <p className="text-xs font-medium text-slate-600">
            {t("common.loading")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMobileMenu={() => setMobileOpen(true)} />
        {isMockMode && (
          <div className="no-print flex items-center justify-between gap-2 border-b border-amber-200/80 bg-amber-50/70 px-4 py-1.5 text-[11px] text-amber-900 lg:px-6">
            <div className="flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
              <span>
                <strong>Demonstration Mode:</strong> Displaying local demo data
                (in-browser persistence). Production persistence and RBAC will connect to
                Django REST Framework + PostgreSQL.
              </span>
            </div>
            <span className="hidden font-mono text-[10px] text-amber-800 sm:inline">
              Date: {getTodayIso()}
            </span>
          </div>
        )}
        <main className="flex-1 px-4 py-5 lg:px-6 lg:py-6">
          <Breadcrumbs />
          {children}
        </main>
      </div>
    </div>
  );
}
