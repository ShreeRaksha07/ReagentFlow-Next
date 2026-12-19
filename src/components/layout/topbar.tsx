"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  LogOut,
  Menu,
  Settings,
  Shield,
  UserCheck,
} from "lucide-react";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { ROLE_LABELS } from "@/lib/constants/roles";
import { UserRole } from "@/types";
import { GlobalSearch } from "./global-search";
import { NotificationsPopover } from "./notifications-popover";
import { RoleBadge } from "@/components/shared/status-badge";
import { useLanguage } from "@/lib/i18n/language-context";
import { LanguageSelector } from "./language-selector";

const DEMO_ROLES: UserRole[] = ["QC_MANAGER", "STAFF", "VIEWER"];

export function Topbar({ onOpenMobileMenu }: { onOpenMobileMenu: () => void }) {
  const router = useRouter();
  const { currentUser, logout, loginWithDemoRole, settings } = useInventory();
  const { addToast } = useToast();
  const { t } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEsc);
    };
  }, []);

  const handleLogout = () => {
    setMenuOpen(false);
    logout();
    router.push("/login");
  };

  const handleSwitchDemoRole = async (role: UserRole) => {
    await loginWithDemoRole(role);
    setMenuOpen(false);
    addToast({
      title: `Switched demo role to ${ROLE_LABELS[role]}`,
      description: "UI permissions updated for previewing role-aware workflows.",
      variant: "info",
    });
  };

  const initials = currentUser?.fullName
    ? currentUser.fullName
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "QC";

  return (
    <header className="no-print sticky top-0 z-30 flex h-15 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 lg:px-6">
      <div className="flex flex-1 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-md border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="hidden sm:block text-xs font-medium text-slate-500 whitespace-nowrap">
          {settings.company.companyName.split(" ")[0]} QC
        </div>

        <GlobalSearch />
      </div>

      <div className="flex items-center gap-2.5">
        <LanguageSelector compact />
        <NotificationsPopover />

        <div ref={dropdownRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-label="Employee profile menu"
            className="flex items-center gap-2.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-left transition-colors hover:bg-slate-50 cursor-pointer"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0f2942] text-xs font-bold text-white">
              {initials}
            </div>
            <div className="hidden md:block leading-tight">
              <p className="text-xs font-semibold text-slate-900">
                {currentUser?.fullName ?? "Guest User"}
              </p>
              <p className="text-[11px] text-slate-500">
                {currentUser ? ROLE_LABELS[currentUser.role] : "Signed Out"}
              </p>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-11 z-50 w-64 rounded-lg border border-slate-200 bg-white py-1.5 shadow-xl">
              <div className="border-b border-slate-100 px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {currentUser?.fullName}
                  </p>
                  {currentUser && <RoleBadge role={currentUser.role} />}
                </div>
                <p className="mt-0.5 truncate text-[11px] text-slate-500">
                  {currentUser?.email}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {currentUser?.employeeId} · {currentUser?.department}
                </p>
              </div>

              <div className="border-b border-slate-100 px-3.5 py-2">
                <p className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <Shield className="h-3 w-3" aria-hidden="true" />
                  Demo Role Preview
                </p>
                <div className="grid grid-cols-2 gap-1">
                  {DEMO_ROLES.map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => handleSwitchDemoRole(role)}
                      className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        currentUser?.role === role
                          ? "bg-[#0f2942] text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      <UserCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{ROLE_LABELS[role]}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="py-1">
                <Link
                  href="/settings"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Settings className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  {t("common.settings")}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("common.logout")}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
