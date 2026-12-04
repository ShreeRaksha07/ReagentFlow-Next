"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  Edit3,
  Eye,
  FlaskConical,
  Plus,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { ChemicalWithMetrics } from "@/types";
import { DataTable, DataTableColumn } from "@/components/shared/data-table";
import { ChemicalStatusBadge } from "@/components/shared/status-badge";
import { EmptyState, LoadingSkeleton, PageHeader } from "@/components/shared/states";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ChemicalFormDialog } from "@/components/chemicals/chemical-form-dialog";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form-controls";

function ChemicalsContent() {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get("status") ?? "ACTIVE_ONLY";

  const {
    chemicals,
    settings,
    permissions,
    toggleArchiveChemical,
  } = useInventory();
  const { addToast } = useToast();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ChemicalWithMetrics | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ChemicalWithMetrics | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chemicals.filter((c) => {
      if (categoryFilter !== "ALL" && c.category !== categoryFilter) return false;
      if (statusFilter === "ACTIVE_ONLY" && c.isArchived) return false;
      else if (
        statusFilter !== "ALL" &&
        statusFilter !== "ACTIVE_ONLY" &&
        c.status !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
      );
    });
  }, [chemicals, search, categoryFilter, statusFilter]);

  const columns: DataTableColumn<ChemicalWithMetrics>[] = [
    {
      key: "name",
      header: "Chemical",
      sortValue: (r) => r.name,
      cell: (r) => (
        <div className="min-w-[200px]">
          <Link
            href={`/chemicals/${r.id}`}
            className="font-semibold text-slate-900 hover:text-[#0f2942] hover:underline"
          >
            {r.name}
          </Link>
          <p className="mt-0.5 font-mono text-[11px] text-slate-500">{r.code}</p>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      sortValue: (r) => r.category,
      cell: (r) => <span className="text-xs text-slate-700">{r.category}</span>,
    },
    {
      key: "unit",
      header: "Unit",
      sortValue: (r) => r.unit,
      cell: (r) => <span className="font-mono text-xs">{r.unit}</span>,
    },
    {
      key: "eligibleStock",
      header: "Eligible Stock",
      align: "right",
      sortValue: (r) => r.eligibleStock,
      cell: (r) => (
        <div className="text-right">
          <span className="font-mono font-semibold text-slate-900">
            {r.eligibleStock} {r.unit}
          </span>
          {(r.quarantinedStock > 0 || r.expiredStock > 0) && (
            <p className="text-[10px] text-red-600">
              {r.quarantinedStock > 0 ? `${r.quarantinedStock} quar.` : ""}
              {r.quarantinedStock > 0 && r.expiredStock > 0 ? " · " : ""}
              {r.expiredStock > 0 ? `${r.expiredStock} exp.` : ""}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "minStockLevel",
      header: "Min Threshold",
      align: "right",
      sortValue: (r) => r.minStockLevel,
      cell: (r) => (
        <span className="font-mono text-xs text-slate-600">
          {r.minStockLevel} {r.unit}
        </span>
      ),
    },
    {
      key: "activeBatchCount",
      header: "Active Batches",
      align: "center",
      sortValue: (r) => r.activeBatchCount,
      cell: (r) => (
        <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-slate-100 px-2 font-mono text-xs font-semibold text-slate-800">
          {r.activeBatchCount}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortValue: (r) => r.status,
      cell: (r) => <ChemicalStatusBadge status={r.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      cell: (r) => (
        <div className="flex items-center justify-end gap-1">
          <Link href={`/chemicals/${r.id}`}>
            <Button variant="ghost" size="sm" title="View details">
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">View {r.name}</span>
            </Button>
          </Link>
          {permissions.canManageChemicals && (
            <>
              <Button
                variant="ghost"
                size="sm"
                title="Edit chemical"
                onClick={() => {
                  setEditing(r);
                  setFormOpen(true);
                }}
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only">Edit {r.name}</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                title={r.isArchived ? "Restore chemical" : "Archive chemical"}
                onClick={() => setArchiveTarget(r)}
              >
                {r.isArchived ? (
                  <ArchiveRestore className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                ) : (
                  <Archive className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                )}
                <span className="sr-only">
                  {r.isArchived ? "Restore" : "Archive"} {r.name}
                </span>
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Chemical Inventory Master"
        description="Manage registered laboratory reagents, poultry disinfectants, safety profiles, and minimum stock thresholds."
        actions={
          permissions.canManageChemicals && (
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Chemical
            </Button>
          )
        }
      />

      <DataTable
        caption="Registered chemical inventory master records"
        data={filtered}
        columns={columns}
        getRowId={(r) => r.id}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by name, code, or category..."
        pageSize={settings.employeePreferences.tablePageSize}
        filterControls={
          <>
            <Select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-48"
            >
              <option value="ALL">All Categories</option>
              {settings.chemicalCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by inventory status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-44"
            >
              <option value="ACTIVE_ONLY">Active Master (Non-Archived)</option>
              <option value="ALL">All Including Archived</option>
              <option value="Healthy">Healthy</option>
              <option value="Low Stock">Low Stock</option>
              <option value="Out of Stock">Out of Stock</option>
              <option value="Archived">Archived</option>
            </Select>
          </>
        }
        emptyState={
          <EmptyState
            icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />}
            title="No chemicals match these filters"
            description="Adjust your search query or category/status filters, or register a new chemical."
          />
        }
      />

      <ChemicalFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editingChemical={editing}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
        title={
          archiveTarget?.isArchived
            ? "Restore Chemical Master Record"
            : "Archive Chemical Master Record"
        }
        description={
          archiveTarget?.isArchived
            ? `Restoring "${archiveTarget.name}" makes it eligible for new batch receipts and FEFO stock-out issues.`
            : `Archiving "${archiveTarget?.name}" hides it from active operations and blocks future stock issues while preserving batch & audit history.`
        }
        confirmLabel={archiveTarget?.isArchived ? "Restore Chemical" : "Archive Chemical"}
        variant={archiveTarget?.isArchived ? "default" : "warning"}
        details={
          archiveTarget
            ? [
                { label: "Chemical Code", value: archiveTarget.code },
                {
                  label: "Eligible Stock",
                  value: `${archiveTarget.eligibleStock} ${archiveTarget.unit}`,
                },
              ]
            : undefined
        }
        onConfirm={() => {
          if (!archiveTarget) return;
          toggleArchiveChemical(archiveTarget.id);
          addToast({
            title: archiveTarget.isArchived
              ? "Chemical Restored"
              : "Chemical Archived",
            description: `${archiveTarget.name} status updated.`,
            variant: "info",
          });
          setArchiveTarget(null);
        }}
      />
    </div>
  );
}

export default function ChemicalsPage() {
  return (
    <AppShell>
      <Suspense fallback={<LoadingSkeleton rows={6} />}>
        <ChemicalsContent />
      </Suspense>
    </AppShell>
  );
}
