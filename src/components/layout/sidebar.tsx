"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Building2,
  ChevronLeft,
  ChevronRight,
  FileText,
  FlaskConical,
  History,
  Layers,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { NavItemConfig, SIDEBAR_NAV_ITEMS } from "@/lib/constants/navigation";
import { useInventory } from "@/lib/store/inventory-context";
import { cn } from "@/lib/utils/cn";

function NavIcon({ iconKey }: { iconKey: NavItemConfig["iconKey"] }) {
  const cls = "h-4 w-4 shrink-0";
  switch (iconKey) {
    case "dashboard":
      return <LayoutDashboard className={cls} aria-hidden="true" />;
    case "chemicals":
      return <FlaskConical className={cls} aria-hidden="true" />;
    case "batches":
      return <Layers className={cls} aria-hidden="true" />;
    case "stock":
      return <ArrowLeftRight className={cls} aria-hidden="true" />;
    case "suppliers":
      return <Building2 className={cls} aria-hidden="true" />;
    case "alerts":
      return <Bell className={cls} aria-hidden="true" />;
    case "reports":
      return <BarChart3 className={cls} aria-hidden="true" />;
    case "employees":
      return <Users className={cls} aria-hidden="true" />;
    case "audit":
      return <History className={cls} aria-hidden="true" />;
    case "documents":
      return <FileText className={cls} aria-hidden="true" />;
    case "settings":
      return <Settings className={cls} aria-hidden="true" />;
  }
}

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname();
  const { currentUser, unreadAlertCount, settings } = useInventory();

  const visibleItems = SIDEBAR_NAV_ITEMS.filter(
    (item) => !currentUser || item.roles.includes(currentUser.role)
  );

  const renderLinks = (isCollapsed: boolean) => (
    <nav aria-label="Primary Sidebar Navigation" className="flex-1 space-y-1 px-2.5 py-3">
      {visibleItems.map((item) => {
        const isActive =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        const showAlertCount = item.iconKey === "alerts" && unreadAlertCount > 0;

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onCloseMobile}
            title={isCollapsed ? item.label : undefined}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "group flex items-center justify-between rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-[#0f2942] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
              isCollapsed && "justify-center px-2"
            )}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <NavIcon iconKey={item.iconKey} />
              {!isCollapsed && <span className="truncate">{item.label}</span>}
            </span>
            {!isCollapsed && showAlertCount && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-red-100 text-red-700"
                )}
              >
                {unreadAlertCount}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={cn(
          "no-print hidden lg:flex lg:flex-col lg:shrink-0 border-r border-slate-200 bg-white transition-[width] duration-200",
          collapsed ? "w-[68px]" : "w-64"
        )}
      >
        <div className="flex h-15 items-center justify-between border-b border-slate-200 px-3.5">
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#0f2942] text-white">
              <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-[#0f2942]">
                  ReagentFlow
                </p>
                <p className="truncate text-[10px] font-medium text-slate-500">
                  {settings.company.facilityCode} · Poultry QC
                </p>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="flex flex-1 flex-col overflow-y-auto thin-scrollbar">
          {renderLinks(collapsed)}
        </div>

        {!collapsed && (
          <div className="border-t border-slate-200 p-3">
            <div className="rounded-md border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px] text-emerald-900">
              <p className="font-semibold">FEFO Active Enforcement</p>
              <p className="mt-0.5 text-emerald-700">
                API Target: Django REST + PostgreSQL
              </p>
            </div>
          </div>
        )}
      </aside>

      {/* Mobile slide-over navigation drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile Navigation Drawer"
            className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-2xl"
          >
            <div className="flex h-15 items-center justify-between border-b border-slate-200 px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0f2942] text-white">
                  <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#0f2942]">ReagentFlow</p>
                  <p className="text-[10px] text-slate-500">Poultry QC Inventory</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto thin-scrollbar">
              {renderLinks(false)}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
