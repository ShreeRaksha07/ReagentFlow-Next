"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, ExternalLink } from "lucide-react";
import { useInventory } from "@/lib/store/inventory-context";
import { AlertSeverityBadge } from "@/components/shared/status-badge";
import { formatDisplayDate } from "@/lib/utils/date";
import { useLanguage } from "@/lib/i18n/language-context";

export function NotificationsPopover() {
  const { alerts, unreadAlertCount, markAlertRead, markAllAlertsRead, settings } =
    useInventory();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEsc);
    };
  }, []);

  const topAlerts = alerts.slice(0, 5);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Notifications (${unreadAlertCount} unread)`}
        className="relative flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadAlertCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unreadAlertCount > 99 ? "99+" : unreadAlertCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-50 w-80 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                {t("notifications.title")}
              </p>
              <p className="text-[11px] text-slate-500">
                {unreadAlertCount} unread · {alerts.length} active
              </p>
            </div>
            {unreadAlertCount > 0 && (
              <button
                type="button"
                onClick={markAllAlertsRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0f2942] hover:underline cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {t("notifications.markAllRead")}
              </button>
            )}
          </div>

          <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto thin-scrollbar">
            {topAlerts.length === 0 ? (
              <li className="px-4 py-6 text-center text-xs text-slate-500">
                No active inventory alerts.
              </li>
            ) : (
              topAlerts.map((alert) => (
                <li
                  key={alert.id}
                  className={alert.isRead ? "bg-white px-4 py-3" : "bg-sky-50/40 px-4 py-3"}
                >
                  <div className="flex items-start justify-between gap-2">
                    <AlertSeverityBadge severity={alert.severity} />
                    <span className="text-[11px] text-slate-400">
                      {formatDisplayDate(
                        alert.createdAt,
                        settings.employeePreferences.dateFormat
                      )}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-semibold text-slate-900">
                    {alert.title}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">
                    {alert.message}
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <Link
                      href={alert.actionHref}
                      onClick={() => {
                        markAlertRead(alert.id);
                        setOpen(false);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f2942] hover:underline"
                    >
                      {t("notifications.viewRecord")}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </Link>
                    {!alert.isRead && (
                      <button
                        type="button"
                        onClick={() => markAlertRead(alert.id)}
                        className="text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {t("notifications.markRead")}
                      </button>
                    )}
                  </div>
                </li>
              ))
            )}
          </ul>

          <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-center">
            <Link
              href="/alerts"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-[#0f2942] hover:underline"
            >
              {t("notifications.openCenter")} →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
