"use client";

import React, { useMemo, useState } from "react";
import { Eye, History, Lock } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useInventory } from "@/lib/store/inventory-context";
import { AuditLogEntry } from "@/types";
import { DataTable, DataTableColumn } from "@/components/shared/data-table";
import { EmptyState, PageHeader } from "@/components/shared/states";
import { RoleRestrictedNotice } from "@/components/shared/role-guard";
import { Dialog } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form-controls";
import { formatDateTime } from "@/lib/utils/date";
import { useLanguage } from "@/lib/i18n/language-context";

export default function AuditLogsPage() {
  const { auditLogs, employees, settings, permissions } = useInventory();
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("ALL");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

  const uniqueActions = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.action))).sort(),
    [auditLogs]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (employeeFilter !== "ALL" && l.employeeId !== employeeFilter) return false;
      if (actionFilter !== "ALL" && l.action !== actionFilter) return false;
      const day = l.timestamp.slice(0, 10);
      if (dateFrom && day < dateFrom) return false;
      if (dateTo && day > dateTo) return false;
      if (!q) return true;
      return (
        l.activityId.toLowerCase().includes(q) ||
        l.employeeName.toLowerCase().includes(q) ||
        l.affectedRecord.toLowerCase().includes(q) ||
        l.module.toLowerCase().includes(q) ||
        l.updatedValue.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, search, employeeFilter, actionFilter, dateFrom, dateTo]);

  const columns: DataTableColumn<AuditLogEntry>[] = [
    {
      key: "activityId",
      header: "Activity ID",
      sortValue: (r) => r.activityId,
      cell: (r) => (
        <span className="font-mono text-xs font-semibold text-slate-900">
          {r.activityId}
        </span>
      ),
    },
    {
      key: "employeeName",
      header: t("table.employee"),
      sortValue: (r) => r.employeeName,
      cell: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-slate-900">{r.employeeName}</p>
          <p className="text-[11px] text-slate-500">{r.employeeRole}</p>
        </div>
      ),
    },
    {
      key: "action",
      header: t("common.actions"),
      sortValue: (r) => r.action,
      cell: (r) => (
        <Badge variant="navy">{r.action.replace(/_/g, " ")}</Badge>
      ),
    },
    {
      key: "module",
      header: "Module",
      sortValue: (r) => r.module,
      cell: (r) => <span className="text-xs font-medium text-slate-700">{r.module}</span>,
    },
    {
      key: "affectedRecord",
      header: "Affected Record",
      sortValue: (r) => r.affectedRecord,
      cell: (r) => (
        <span className="block max-w-[220px] truncate text-xs text-slate-800">
          {r.affectedRecord}
        </span>
      ),
    },
    {
      key: "values",
      header: "Previous → Updated",
      cell: (r) => (
        <div className="max-w-[220px] text-[11px]">
          <p className="truncate text-slate-500">{r.previousValue}</p>
          <p className="truncate font-semibold text-slate-900">→ {r.updatedValue}</p>
        </div>
      ),
    },
    {
      key: "timestamp",
      header: "Timestamp",
      sortValue: (r) => r.timestamp,
      cell: (r) => (
        <span className="whitespace-nowrap text-xs text-slate-600">
          {formatDateTime(r.timestamp)}
        </span>
      ),
    },
    {
      key: "inspect",
      header: t("table.details"),
      align: "right",
      cell: (r) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setSelectedLog(r)}
          title="View audit detail"
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="sr-only">View {r.activityId}</span>
        </Button>
      ),
    },
  ];

  return (
    <AppShell>
      {!permissions.canViewAuditLogs ? (
        <RoleRestrictedNotice
          allowedRoles={["QC_MANAGER"]}
          moduleName="Audit Logs"
        />
      ) : (
        <div className="space-y-5">
          <PageHeader
            title={t("audit.title")}
            description={t("audit.description")}
            actions={
              <Badge variant="neutral" className="px-3 py-1">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Append-Only · Immutable Ledger
              </Badge>
            }
          />

          <DataTable
            caption="Immutable audit log entries"
            data={filtered}
            columns={columns}
            getRowId={(r) => r.id}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search activity ID, record, employee..."
            defaultSortKey="timestamp"
            defaultSortDir="descending"
            pageSize={settings.employeePreferences.tablePageSize}
            filterControls={
              <>
                <Select
                  aria-label="Filter by employee"
                  value={employeeFilter}
                  onChange={(e) => setEmployeeFilter(e.target.value)}
                  className="w-44"
                >
                  <option value="ALL">All Employees</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName}
                    </option>
                  ))}
                </Select>
                <Select
                  aria-label="Filter by action"
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  className="w-44"
                >
                  <option value="ALL">All Actions</option>
                  {uniqueActions.map((act) => (
                    <option key={act} value={act}>
                      {act.replace(/_/g, " ")}
                    </option>
                  ))}
                </Select>
                <Input
                  type="date"
                  aria-label="Audit start date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-36"
                />
                <Input
                  type="date"
                  aria-label="Audit end date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-36"
                />
              </>
            }
            emptyState={
              <EmptyState
                icon={<History className="h-5 w-5" aria-hidden="true" />}
                title="No audit events found"
                description="Adjust your search, employee, action, or date range filters."
              />
            }
          />

          <Dialog
            open={Boolean(selectedLog)}
            onOpenChange={(open) => !open && setSelectedLog(null)}
            title={`Audit Event ${selectedLog?.activityId ?? ""}`}
            description="Immutable audit snapshot (cannot be modified or deleted from frontend)."
            maxWidthClass="max-w-lg"
          >
            {selectedLog && (
              <dl className="divide-y divide-slate-100 text-xs">
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Timestamp</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {formatDateTime(selectedLog.timestamp)}
                  </dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Employee</dt>
                  <dd className="font-semibold text-slate-900">
                    {selectedLog.employeeName} ({selectedLog.employeeRole})
                  </dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Module / Action</dt>
                  <dd className="font-semibold text-slate-900">
                    {selectedLog.module} · {selectedLog.action}
                  </dd>
                </div>
                <div className="py-2">
                  <dt className="text-slate-500">Affected Record</dt>
                  <dd className="mt-1 font-medium text-slate-900">
                    {selectedLog.affectedRecord}
                  </dd>
                </div>
                <div className="grid grid-cols-2 gap-3 py-2.5">
                  <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                    <dt className="text-[11px] font-semibold text-slate-500">
                      Previous Value
                    </dt>
                    <dd className="mt-1 font-mono text-slate-800">
                      {selectedLog.previousValue}
                    </dd>
                  </div>
                  <div className="rounded border border-emerald-200 bg-emerald-50/50 p-2.5">
                    <dt className="text-[11px] font-semibold text-emerald-800">
                      Updated Value
                    </dt>
                    <dd className="mt-1 font-mono text-slate-900">
                      {selectedLog.updatedValue}
                    </dd>
                  </div>
                </div>
                {selectedLog.notes && (
                  <div className="py-2">
                    <dt className="text-slate-500">Notes</dt>
                    <dd className="mt-1 text-slate-700">{selectedLog.notes}</dd>
                  </div>
                )}
              </dl>
            )}
          </Dialog>
        </div>
      )}
    </AppShell>
  );
}
