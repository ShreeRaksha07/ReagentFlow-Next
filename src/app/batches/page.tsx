"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, Layers, Plus, ShieldAlert, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { BatchWithDetails } from "@/types";
import { DataTable, DataTableColumn } from "@/components/shared/data-table";
import { BatchStatusBadge } from "@/components/shared/status-badge";
import { EmptyState, LoadingSkeleton, PageHeader } from "@/components/shared/states";
import { BatchFormDialog } from "@/components/batches/batch-form-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/form-controls";
import { formatDisplayDate } from "@/lib/utils/date";
import { useLanguage } from "@/lib/i18n/language-context";

function BatchesContent() {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get("status") ?? "ALL";
  const initialAction = searchParams.get("action") === "new";
  const initialChemId = searchParams.get("chemicalId") ?? undefined;

  const {
    batches,
    chemicals,
    settings,
    permissions,
    toggleQuarantineBatch,
  } = useInventory();
  const { addToast } = useToast();
  const { t } = useLanguage();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [chemicalFilter, setChemicalFilter] = useState(initialChemId ?? "ALL");
  const [registerOpen, setRegisterOpen] = useState(initialAction);
  const [quarantineTarget, setQuarantineTarget] = useState<BatchWithDetails | null>(null);
  const [quarantineReason, setQuarantineReason] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return batches
      .filter((b) => {
        if (statusFilter !== "ALL" && b.status !== statusFilter) return false;
        if (chemicalFilter !== "ALL" && b.chemicalId !== chemicalFilter) return false;
        if (!q) return true;
        return (
          b.batchNumber.toLowerCase().includes(q) ||
          b.chemicalName.toLowerCase().includes(q) ||
          b.supplierName.toLowerCase().includes(q) ||
          b.storageLocation.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  }, [batches, search, statusFilter, chemicalFilter]);

  const dateFmt = settings.employeePreferences.dateFormat;

  const columns: DataTableColumn<BatchWithDetails>[] = [
    {
      key: "batchNumber",
      header: t("table.batch"),
      sortValue: (r) => r.batchNumber,
      cell: (r) => (
        <div>
          <Link
            href={`/batches/${r.id}`}
            className="font-mono text-xs font-bold text-[#0f2942] hover:underline"
          >
            {r.batchNumber}
          </Link>
          {r.fefoRank && (
            <div className="mt-1">
              <Badge variant={r.fefoRank === 1 ? "navy" : "neutral"}>
                {r.fefoRank === 1 ? "FEFO #1 · Issue First" : `FEFO #${r.fefoRank}`}
              </Badge>
            </div>
          )}
        </div>
      ),
    },
    {
      key: "chemicalName",
      header: t("table.chemical"),
      sortValue: (r) => r.chemicalName,
      cell: (r) => (
        <div className="min-w-[180px]">
          <Link
            href={`/chemicals/${r.chemicalId}`}
            className="text-xs font-semibold text-slate-900 hover:underline"
          >
            {r.chemicalName}
          </Link>
          <p className="font-mono text-[11px] text-slate-500">{r.chemicalCode}</p>
        </div>
      ),
    },
    {
      key: "supplierName",
      header: t("table.supplier"),
      sortValue: (r) => r.supplierName,
      cell: (r) => <span className="text-xs text-slate-600">{r.supplierName}</span>,
    },
    {
      key: "availableQuantity",
      header: "Available / Recv.",
      align: "right",
      sortValue: (r) => r.availableQuantity,
      cell: (r) => (
        <span className="font-mono text-xs font-semibold text-slate-900">
          {r.availableQuantity} / {r.receivedQuantity} {r.unit}
        </span>
      ),
    },
    {
      key: "receivedDate",
      header: "Mfg / Received",
      sortValue: (r) => r.receivedDate,
      cell: (r) => (
        <div className="text-[11px] text-slate-600">
          <p>Mfg: {formatDisplayDate(r.manufacturingDate, dateFmt)}</p>
          <p>Rec: {formatDisplayDate(r.receivedDate, dateFmt)}</p>
        </div>
      ),
    },
    {
      key: "expiryDate",
      header: "Expiry Date",
      sortValue: (r) => r.expiryDate,
      cell: (r) => (
        <div>
          <p className="text-xs font-medium text-slate-900">
            {formatDisplayDate(r.expiryDate, dateFmt)}
          </p>
          <p
            className={`text-[11px] font-medium ${
              r.daysUntilExpiry < 0
                ? "text-red-600"
                : r.daysUntilExpiry <= settings.expiryThresholds.warningDays
                  ? "text-amber-700"
                  : "text-slate-500"
            }`}
          >
            {r.daysUntilExpiry < 0
              ? `${Math.abs(r.daysUntilExpiry)}d expired`
              : `${r.daysUntilExpiry}d remaining`}
          </p>
        </div>
      ),
    },
    {
      key: "storageLocation",
      header: t("table.location"),
      sortValue: (r) => r.storageLocation,
      cell: (r) => <span className="text-xs text-slate-600">{r.storageLocation}</span>,
    },
    {
      key: "status",
      header: t("table.status"),
      sortValue: (r) => r.status,
      cell: (r) => <BatchStatusBadge status={r.status} />,
    },
    {
      key: "actions",
      header: t("table.actions"),
      align: "right",
      cell: (r) => (
        <div className="flex items-center justify-end gap-1">
          <Link href={`/batches/${r.id}`}>
            <Button variant="ghost" size="sm" title="Batch details">
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">View batch {r.batchNumber}</span>
            </Button>
          </Link>
          {permissions.canQuarantineBatches && r.availableQuantity > 0 && (
            <Button
              variant="ghost"
              size="sm"
              title={
                r.isQuarantined ? "Release from quarantine" : "Place in quarantine"
              }
              onClick={() => {
                setQuarantineTarget(r);
                setQuarantineReason(r.quarantineReason ?? "");
              }}
            >
              {r.isQuarantined ? (
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
              )}
              <span className="sr-only">
                {r.isQuarantined ? "Release" : "Quarantine"} {r.batchNumber}
              </span>
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("batches.title")}
        description={t("batches.description")}
        actions={
          permissions.canRegisterBatches && (
            <Button onClick={() => setRegisterOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("batches.register")}
            </Button>
          )
        }
      />

      <DataTable
        caption="Registered chemical batches with FEFO priority"
        data={filtered}
        columns={columns}
        getRowId={(r) => r.id}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={t("batches.search")}
        defaultSortKey="expiryDate"
        defaultSortDir="ascending"
        pageSize={settings.employeePreferences.tablePageSize}
        filterControls={
          <>
            <Select
              aria-label="Filter by chemical"
              value={chemicalFilter}
              onChange={(e) => setChemicalFilter(e.target.value)}
              className="w-52"
            >
              <option value="ALL">All Chemicals</option>
              {chemicals.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by batch status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-40"
            >
              <option value="ALL">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Expiring Soon">Expiring Soon</option>
              <option value="Expired">Expired</option>
              <option value="Quarantined">Quarantined</option>
              <option value="Depleted">Depleted</option>
            </Select>
          </>
        }
        emptyState={
          <EmptyState
            icon={<Layers className="h-5 w-5" aria-hidden="true" />}
            title="No batches match your filters"
            description="Adjust the chemical or status filter, or register a new batch."
          />
        }
      />

      <BatchFormDialog
        open={registerOpen}
        onOpenChange={setRegisterOpen}
        defaultChemicalId={initialChemId}
      />

      <Dialog
        open={Boolean(quarantineTarget)}
        onOpenChange={(open) => !open && setQuarantineTarget(null)}
        title={
          quarantineTarget?.isQuarantined
            ? `Release Quarantine: ${quarantineTarget.batchNumber}`
            : `Quarantine Batch: ${quarantineTarget?.batchNumber}`
        }
        description={
          quarantineTarget?.isQuarantined
            ? "Releasing this batch restores eligibility for FEFO stock-out if unexpired."
            : "Quarantined batches are immediately excluded from eligible stock and blocked from normal issuance."
        }
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="q-reason" required={!quarantineTarget?.isQuarantined}>
              QC Disposition / Audit Remarks
            </Label>
            <Textarea
              id="q-reason"
              rows={3}
              value={quarantineReason}
              onChange={(e) => setQuarantineReason(e.target.value)}
              placeholder={
                quarantineTarget?.isQuarantined
                  ? "Confirm re-assay passed and QC Manager authorization..."
                  : "State reason for QC quarantine hold (e.g. out-of-spec assay, damaged seal)..."
              }
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setQuarantineTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant={quarantineTarget?.isQuarantined ? "success" : "destructive"}
              disabled={!quarantineTarget?.isQuarantined && !quarantineReason.trim()}
              onClick={() => {
                if (!quarantineTarget) return;
                toggleQuarantineBatch(quarantineTarget.id, quarantineReason.trim());
                addToast({
                  title: quarantineTarget.isQuarantined
                    ? "Batch Released from Quarantine"
                    : "Batch Placed in Quarantine",
                  description: `Batch ${quarantineTarget.batchNumber} updated.`,
                  variant: quarantineTarget.isQuarantined ? "success" : "warning",
                });
                setQuarantineTarget(null);
              }}
            >
              {quarantineTarget?.isQuarantined ? "Release Hold" : "Confirm Quarantine"}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

export default function BatchesPage() {
  return (
    <AppShell>
      <Suspense fallback={<LoadingSkeleton rows={6} />}>
        <BatchesContent />
      </Suspense>
    </AppShell>
  );
}
