"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  MailOpen,
  ShieldAlert,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { AlertCategory, AlertSeverity } from "@/types";
import { AlertSeverityBadge } from "@/components/shared/status-badge";
import { EmptyState, PageHeader } from "@/components/shared/states";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/form-controls";
import { formatDisplayDate } from "@/lib/utils/date";

export default function AlertsPage() {
  const {
    alerts,
    unreadAlertCount,
    permissions,
    settings,
    markAlertRead,
    markAllAlertsRead,
    acknowledgeAlert,
  } = useInventory();
  const { addToast } = useToast();

  const [categoryFilter, setCategoryFilter] = useState<"ALL" | AlertCategory>("ALL");
  const [severityFilter, setSeverityFilter] = useState<"ALL" | AlertSeverity>("ALL");
  const [readFilter, setReadFilter] = useState<"ALL" | "UNREAD" | "UNACKNOWLEDGED">("ALL");

  const filtered = useMemo(() => {
    return alerts.filter((a) => {
      if (categoryFilter !== "ALL" && a.category !== categoryFilter) return false;
      if (severityFilter !== "ALL" && a.severity !== severityFilter) return false;
      if (readFilter === "UNREAD" && a.isRead) return false;
      if (readFilter === "UNACKNOWLEDGED" && a.isAcknowledged) return false;
      return true;
    });
  }, [alerts, categoryFilter, severityFilter, readFilter]);

  const counts = useMemo(() => {
    return {
      total: alerts.length,
      critical: alerts.filter((a) => a.severity === "Critical").length,
      expiry: alerts.filter((a) => a.category === "EXPIRY").length,
      stock: alerts.filter((a) => a.category === "STOCK").length,
    };
  }, [alerts]);

  const dateFmt = settings.employeePreferences.dateFormat;

  return (
    <AppShell>
      <div className="space-y-5">
        <PageHeader
          title="Alerts & Notification Center"
          description="Deduplicated expiry warnings, low-stock alerts, and pending QC approval notifications."
          actions={
            unreadAlertCount > 0 && (
              <Button variant="outline" size="sm" onClick={markAllAlertsRead}>
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Mark All Read ({unreadAlertCount})
              </Button>
            )
          }
        />

        {/* Summary Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card>
            <CardContent className="p-3.5">
              <p className="text-xs text-slate-500">Active Alerts</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{counts.total}</p>
            </CardContent>
          </Card>
          <Card className={counts.critical > 0 ? "border-red-200" : undefined}>
            <CardContent className="p-3.5">
              <p className="text-xs text-slate-500">Critical Severity</p>
              <p className="mt-1 text-xl font-bold text-red-700">{counts.critical}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <p className="text-xs text-slate-500">Expiry Alerts</p>
              <p className="mt-1 text-xl font-bold text-amber-700">{counts.expiry}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <p className="text-xs text-slate-500">Stock Alerts</p>
              <p className="mt-1 text-xl font-bold text-[#0f2942]">{counts.stock}</p>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-slate-200 bg-white p-3.5">
          <Select
            aria-label="Filter by alert category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as "ALL" | AlertCategory)}
            className="w-44"
          >
            <option value="ALL">All Categories</option>
            <option value="EXPIRY">Expiry Alerts</option>
            <option value="STOCK">Stock Alerts</option>
            <option value="OPERATIONAL">Operational &amp; Approvals</option>
          </Select>

          <Select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as "ALL" | AlertSeverity)}
            className="w-40"
          >
            <option value="ALL">All Severities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Info">Info</option>
          </Select>

          <Select
            aria-label="Filter by read status"
            value={readFilter}
            onChange={(e) =>
              setReadFilter(e.target.value as "ALL" | "UNREAD" | "UNACKNOWLEDGED")
            }
            className="w-44"
          >
            <option value="ALL">All Statuses</option>
            <option value="UNREAD">Unread Only</option>
            <option value="UNACKNOWLEDGED">Unacknowledged</option>
          </Select>
        </div>

        {/* Alert Cards */}
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-5 w-5" aria-hidden="true" />}
            title="No matching alerts"
            description="No active notifications match the selected category or severity filters."
          />
        ) : (
          <div className="space-y-2.5">
            {filtered.map((alert) => (
              <Card
                key={alert.id}
                className={!alert.isRead ? "border-l-4 border-l-[#0f2942]" : undefined}
              >
                <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <AlertSeverityBadge severity={alert.severity} />
                      <Badge variant="neutral">{alert.category}</Badge>
                      {!alert.isRead && <Badge variant="navy">Unread</Badge>}
                      {alert.isAcknowledged && (
                        <Badge variant="success">
                          Acknowledged by {alert.acknowledgedByName}
                        </Badge>
                      )}
                      <span className="text-[11px] text-slate-400">
                        {formatDisplayDate(alert.createdAt, dateFmt)}
                      </span>
                    </div>

                    <h2 className="text-sm font-semibold text-slate-900">
                      {alert.title}
                    </h2>
                    <p className="text-xs leading-relaxed text-slate-600">
                      {alert.message}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {alert.chemicalName && (
                        <span>Chemical: {alert.chemicalName}</span>
                      )}
                      {alert.batchNumber && (
                        <span className="ml-3 font-mono">
                          Batch: {alert.batchNumber}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link
                      href={alert.actionHref}
                      onClick={() => markAlertRead(alert.id)}
                    >
                      <Button variant="outline" size="sm">
                        View Record
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </Link>

                    {!alert.isRead && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => markAlertRead(alert.id)}
                      >
                        <MailOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        Mark Read
                      </Button>
                    )}

                    {!alert.isAcknowledged &&
                      (permissions.canAcknowledgeAlerts || !alert.requiresApprovalAck) && (
                        <Button
                          variant="default"
                          size="sm"
                          onClick={() => {
                            acknowledgeAlert(alert.id);
                            addToast({
                              title: "Alert Acknowledged",
                              description: alert.title,
                              variant: "success",
                            });
                          }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Acknowledge
                        </Button>
                      )}

                    {!alert.isAcknowledged &&
                      alert.requiresApprovalAck &&
                      !permissions.canAcknowledgeAlerts && (
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-1 text-[11px] text-slate-500">
                          <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                          QC Manager Ack
                        </span>
                      )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
