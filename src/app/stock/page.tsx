"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeftRight, PackageMinus, PackagePlus, Scale } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useInventory } from "@/lib/store/inventory-context";
import { StockTransactionWithDetails } from "@/types";
import { DataTable, DataTableColumn } from "@/components/shared/data-table";
import { ApprovalStatusBadge } from "@/components/shared/status-badge";
import { EmptyState, LoadingSkeleton, PageHeader } from "@/components/shared/states";
import { Tabs, TabOption } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/form-controls";
import { StockInPanel } from "@/components/stock/stock-in-panel";
import { StockOutPanel } from "@/components/stock/stock-out-panel";
import { StockAdjustmentPanel } from "@/components/stock/stock-adjustment-panel";
import { formatDisplayDate } from "@/lib/utils/date";
import { useLanguage } from "@/lib/i18n/language-context";

type StockTab = "in" | "out" | "adjustment";

function StockManagementContent() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const chemParam = searchParams.get("chemicalId") ?? undefined;

  const initialTab: StockTab =
    tabParam === "in" || tabParam === "adjustment" || tabParam === "out"
      ? tabParam
      : "out";

  const { transactions, settings } = useInventory();
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<StockTab>(initialTab);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [approvalFilter, setApprovalFilter] = useState("ALL");

  const pendingCount = useMemo(
    () =>
      transactions.filter(
        (t) => t.type === "ADJUSTMENT" && t.approvalStatus === "Pending Approval"
      ).length,
    [transactions]
  );

  const tabOptions: TabOption<StockTab>[] = [
    {
      value: "out",
      label: "Stock Out (FEFO)",
      icon: <PackageMinus className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      value: "in",
      label: "Stock In (Receipt)",
      icon: <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      value: "adjustment",
      label: "Stock Adjustment",
      count: pendingCount,
      icon: <Scale className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  const filteredTx = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== "ALL" && tx.type !== typeFilter) return false;
      if (approvalFilter !== "ALL" && tx.approvalStatus !== approvalFilter) return false;
      if (!q) return true;
      return (
        tx.transactionCode.toLowerCase().includes(q) ||
        tx.chemicalName.toLowerCase().includes(q) ||
        tx.batchNumber.toLowerCase().includes(q) ||
        tx.performedByName.toLowerCase().includes(q) ||
        (tx.usagePurpose ?? "").toLowerCase().includes(q) ||
        (tx.referenceNumber ?? "").toLowerCase().includes(q)
      );
    });
  }, [transactions, search, typeFilter, approvalFilter]);

  const dateFmt = settings.employeePreferences.dateFormat;

  const columns: DataTableColumn<StockTransactionWithDetails>[] = [
    {
      key: "transactionCode",
      header: "Txn Code",
      sortValue: (r) => r.transactionCode,
      cell: (r) => (
        <span className="font-mono text-xs font-semibold text-slate-900">
          {r.transactionCode}
        </span>
      ),
    },
    {
      key: "type",
      header: t("table.operation"),
      sortValue: (r) => r.type,
      cell: (r) => (
        <Badge
          variant={
            r.type === "STOCK_IN"
              ? "success"
              : r.type === "STOCK_OUT"
                ? "navy"
                : "warning"
          }
        >
          {r.type.replace("_", " ")}
        </Badge>
      ),
    },
    {
      key: "chemicalName",
      header: `${t("table.chemical")} & ${t("table.batch")}`,
      sortValue: (r) => r.chemicalName,
      cell: (r) => (
        <div>
          <Link
            href={`/chemicals/${r.chemicalId}`}
            className="text-xs font-semibold text-slate-900 hover:underline"
          >
            {r.chemicalName}
          </Link>
          <p className="font-mono text-[11px] text-slate-500">
            Batch:{" "}
            <Link href={`/batches/${r.batchId}`} className="hover:underline">
              {r.batchNumber}
            </Link>
          </p>
        </div>
      ),
    },
    {
      key: "quantityDelta",
      header: t("table.quantity"),
      align: "right",
      sortValue: (r) => r.quantityDelta,
      cell: (r) => (
        <div className="text-right font-mono text-xs">
          <span
            className={`font-bold ${
              r.quantityDelta > 0 ? "text-emerald-700" : "text-slate-900"
            }`}
          >
            {r.quantityDelta > 0 ? "+" : ""}
            {r.quantityDelta} {r.unit}
          </span>
          <p className="text-[10px] text-slate-500">
            {r.quantityBefore} → {r.quantityAfter}
          </p>
        </div>
      ),
    },
    {
      key: "details",
      header: "Purpose / Ref",
      cell: (r) => (
        <div className="max-w-xs text-xs text-slate-600">
          <p className="truncate font-medium text-slate-800">
            {r.usagePurpose || r.adjustmentReason || r.referenceNumber || "—"}
          </p>
          <p className="truncate text-[11px] text-slate-500">
            {r.departmentOrLocation || r.supplierName || r.remarks || ""}
          </p>
        </div>
      ),
    },
    {
      key: "approvalStatus",
      header: t("table.approval"),
      sortValue: (r) => r.approvalStatus,
      cell: (r) => <ApprovalStatusBadge status={r.approvalStatus} />,
    },
    {
      key: "performedByName",
      header: t("table.employee"),
      sortValue: (r) => r.performedByName,
      cell: (r) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">{r.performedByName}</p>
          <p className="text-[11px] text-slate-500">
            {formatDisplayDate(r.transactionDate, dateFmt)}
          </p>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("stock.title")}
        description={t("stock.description")}
        actions={<Tabs tabs={tabOptions} activeTab={activeTab} onChange={setActiveTab} />}
      />

      {activeTab === "in" && <StockInPanel defaultChemicalId={chemParam} />}
      {activeTab === "out" && <StockOutPanel defaultChemicalId={chemParam} />}
      {activeTab === "adjustment" && <StockAdjustmentPanel />}

      <div className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          {t("stock.history")}
        </h2>
        <DataTable
          caption="Stock movement transaction history"
          data={filteredTx}
          columns={columns}
          getRowId={(r) => r.id}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder={t("stock.search")}
          pageSize={settings.employeePreferences.tablePageSize}
          filterControls={
            <>
              <Select
                aria-label="Filter by operation type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="w-40"
              >
                <option value="ALL">All Operations</option>
                <option value="STOCK_IN">Stock In</option>
                <option value="STOCK_OUT">Stock Out</option>
                <option value="ADJUSTMENT">Adjustment</option>
              </Select>
              <Select
                aria-label="Filter by approval status"
                value={approvalFilter}
                onChange={(e) => setApprovalFilter(e.target.value)}
                className="w-44"
              >
                <option value="ALL">All Approvals</option>
                <option value="Approved">Approved</option>
                <option value="Pending Approval">Pending Approval</option>
                <option value="Rejected">Rejected</option>
              </Select>
            </>
          }
          emptyState={
            <EmptyState
              icon={<ArrowLeftRight className="h-5 w-5" aria-hidden="true" />}
              title={t("common.noResults")}
              description={t("stock.search")}
            />
          }
        />
      </div>
    </div>
  );
}

export default function StockPage() {
  return (
    <AppShell>
      <Suspense fallback={<LoadingSkeleton rows={6} />}>
        <StockManagementContent />
      </Suspense>
    </AppShell>
  );
}
