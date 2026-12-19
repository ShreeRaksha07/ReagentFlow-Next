"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Building2, Edit3, Eye, Plus } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useInventory } from "@/lib/store/inventory-context";
import { SupplierWithMetrics } from "@/types";
import { DataTable, DataTableColumn } from "@/components/shared/data-table";
import { SupplierStatusBadge } from "@/components/shared/status-badge";
import { EmptyState, PageHeader } from "@/components/shared/states";
import { SupplierFormDialog } from "@/components/suppliers/supplier-form-dialog";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form-controls";
import { formatDisplayDate } from "@/lib/utils/date";
import { useLanguage } from "@/lib/i18n/language-context";

export default function SuppliersPage() {
  const { suppliers, settings, permissions } = useInventory();
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierWithMetrics | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.contactPerson.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q)
      );
    });
  }, [suppliers, search, statusFilter]);

  const dateFmt = settings.employeePreferences.dateFormat;

  const columns: DataTableColumn<SupplierWithMetrics>[] = [
    {
      key: "name",
      header: t("table.supplier"),
      sortValue: (r) => r.name,
      cell: (r) => (
        <div>
          <Link
            href={`/suppliers/${r.id}`}
            className="font-semibold text-slate-900 hover:text-[#0f2942] hover:underline"
          >
            {r.name}
          </Link>
          <p className="font-mono text-[11px] text-slate-500">{r.code}</p>
        </div>
      ),
    },
    {
      key: "contactPerson",
      header: "Primary Contact",
      sortValue: (r) => r.contactPerson,
      cell: (r) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">{r.contactPerson}</p>
          <p className="text-[11px] text-slate-500">{r.phone}</p>
        </div>
      ),
    },
    {
      key: "email",
      header: "Email",
      sortValue: (r) => r.email,
      cell: (r) => <span className="text-xs text-slate-600">{r.email}</span>,
    },
    {
      key: "chemicalsSuppliedCount",
      header: "Chemicals",
      align: "center",
      sortValue: (r) => r.chemicalsSuppliedCount,
      cell: (r) => (
        <span className="font-mono text-xs font-semibold">
          {r.chemicalsSuppliedCount}
        </span>
      ),
    },
    {
      key: "totalBatchesDelivered",
      header: "Batches Delivered",
      align: "center",
      sortValue: (r) => r.totalBatchesDelivered,
      cell: (r) => (
        <span className="font-mono text-xs font-semibold">
          {r.totalBatchesDelivered}
        </span>
      ),
    },
    {
      key: "lastDeliveryDate",
      header: "Last Delivery",
      sortValue: (r) => r.lastDeliveryDate ?? "",
      cell: (r) => (
        <span className="text-xs text-slate-600">
          {formatDisplayDate(r.lastDeliveryDate, dateFmt)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortValue: (r) => r.status,
      cell: (r) => <SupplierStatusBadge status={r.status} />,
    },
    {
      key: "actions",
      header: t("table.actions"),
      align: "right",
      cell: (r) => (
        <div className="flex items-center justify-end gap-1">
          <Link href={`/suppliers/${r.id}`}>
            <Button variant="ghost" size="sm" title="View supplier details">
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">View {r.name}</span>
            </Button>
          </Link>
          {permissions.canManageSuppliers && (
            <Button
              variant="ghost"
              size="sm"
              title="Edit supplier"
              onClick={() => {
                setEditing(r);
                setFormOpen(true);
              }}
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">Edit {r.name}</span>
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <AppShell>
      <div className="space-y-5">
        <PageHeader
          title={t("suppliers.title")}
          description={t("suppliers.description")}
          actions={
            permissions.canManageSuppliers && (
              <Button
                onClick={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t("suppliers.add")}
              </Button>
            )
          }
        />

        <DataTable
          caption="Approved chemical suppliers"
          data={filtered}
          columns={columns}
          getRowId={(r) => r.id}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder={t("suppliers.search")}
          pageSize={settings.employeePreferences.tablePageSize}
          filterControls={
            <Select
              aria-label="Filter by supplier status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-40"
            >
              <option value="ALL">All Statuses</option>
              <option value="Active">Active</option>
              <option value="On Hold">On Hold</option>
              <option value="Inactive">Inactive</option>
            </Select>
          }
          emptyState={
            <EmptyState
              icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
              title={t("common.noResults")}
              description={t("suppliers.search")}
            />
          }
        />

        <SupplierFormDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          editingSupplier={editing}
        />
      </div>
    </AppShell>
  );
}
