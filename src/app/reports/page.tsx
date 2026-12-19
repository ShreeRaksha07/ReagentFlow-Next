"use client";

import React, { useMemo, useState } from "react";
import { Download, FileSpreadsheet, Printer } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { REPORT_DEFINITIONS } from "@/lib/constants/navigation";
import { ReportId } from "@/types";
import { exportRowsToCsv } from "@/lib/utils/inventory";
import {
  formatDisplayDate,
  formatMonthLabel,
  getMonthKey,
  getMonthsAgoIso,
  getTodayIso,
} from "@/lib/utils/date";
import { reportService } from "@/services";
import { PageHeader } from "@/components/shared/states";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/form-controls";
import { useLanguage } from "@/lib/i18n/language-context";

interface ReportTableModel {
  headers: string[];
  rows: (string | number)[][];
}

export default function ReportsPage() {
  const { chemicals, batches, transactions, suppliers, settings, isMockMode, isHydrated } =
    useInventory();
  const { addToast } = useToast();
  const { t } = useLanguage();

  const [selectedReport, setSelectedReport] = useState<ReportId>("current-stock");
  const [dateFromOverride, setDateFromOverride] = useState<string | null>(null);
  const [dateToOverride, setDateToOverride] = useState<string | null>(null);
  const dateFrom = dateFromOverride ?? (isHydrated ? getMonthsAgoIso(6) : "");
  const dateTo = dateToOverride ?? (isHydrated ? getTodayIso() : "");
  const setDateFrom = setDateFromOverride;
  const setDateTo = setDateToOverride;
  const [chemicalFilter, setChemicalFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [supplierFilter, setSupplierFilter] = useState("ALL");

  const activeDefinition = REPORT_DEFINITIONS.find((r) => r.id === selectedReport)!;
  const dateFmt = settings.employeePreferences.dateFormat;

  const filteredChemicals = useMemo(() => {
    return chemicals.filter((c) => {
      if (chemicalFilter !== "ALL" && c.id !== chemicalFilter) return false;
      if (categoryFilter !== "ALL" && c.category !== categoryFilter) return false;
      return true;
    });
  }, [chemicals, chemicalFilter, categoryFilter]);

  const filteredBatches = useMemo(() => {
    const chemIds = new Set(filteredChemicals.map((c) => c.id));
    return batches.filter((b) => {
      if (!chemIds.has(b.chemicalId)) return false;
      if (supplierFilter !== "ALL" && b.supplierId !== supplierFilter) return false;
      return true;
    });
  }, [batches, filteredChemicals, supplierFilter]);

  const filteredTransactions = useMemo(() => {
    const chemIds = new Set(filteredChemicals.map((c) => c.id));
    return transactions.filter((tx) => {
      if (!chemIds.has(tx.chemicalId)) return false;
      if (supplierFilter !== "ALL" && tx.supplierId && tx.supplierId !== supplierFilter) {
        return false;
      }
      if (dateFrom && tx.transactionDate < dateFrom) return false;
      if (dateTo && tx.transactionDate > dateTo) return false;
      return true;
    });
  }, [transactions, filteredChemicals, supplierFilter, dateFrom, dateTo]);

  const reportModel = useMemo<ReportTableModel>(() => {
    switch (selectedReport) {
      case "current-stock":
        return {
          headers: [
            "Code",
            "Chemical Name",
            "Category",
            "Unit",
            "Eligible Stock",
            "Min Level",
            "Quarantined",
            "Expired",
            "Status",
          ],
          rows: filteredChemicals
            .filter((c) => !c.isArchived)
            .map((c) => [
              c.code,
              c.name,
              c.category,
              c.unit,
              c.eligibleStock,
              c.minStockLevel,
              c.quarantinedStock,
              c.expiredStock,
              c.status,
            ]),
        };

      case "batch-wise-inventory":
        return {
          headers: [
            "Batch No.",
            "Chemical",
            "Supplier",
            "Received",
            "Available",
            "Unit",
            "Expiry Date",
            "FEFO Rank",
            "Location",
            "Status",
          ],
          rows: [...filteredBatches]
            .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
            .map((b) => [
              b.batchNumber,
              b.chemicalName,
              b.supplierName,
              b.receivedQuantity,
              b.availableQuantity,
              b.unit,
              formatDisplayDate(b.expiryDate, dateFmt),
              b.fefoRank ? `#${b.fefoRank}` : "—",
              b.storageLocation,
              b.status,
            ]),
        };

      case "expiry-report":
        return {
          headers: [
            "Batch No.",
            "Chemical",
            "Available Qty",
            "Expiry Date",
            "Days Remaining",
            "Risk Tier",
            "Location",
          ],
          rows: filteredBatches
            .filter((b) => b.availableQuantity > 0 && b.daysUntilExpiry <= settings.expiryThresholds.advisoryDays)
            .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry)
            .map((b) => [
              b.batchNumber,
              b.chemicalName,
              `${b.availableQuantity} ${b.unit}`,
              formatDisplayDate(b.expiryDate, dateFmt),
              b.daysUntilExpiry,
              b.expiryTier,
              b.storageLocation,
            ]),
        };

      case "expired-chemicals":
        return {
          headers: [
            "Batch No.",
            "Chemical",
            "Supplier",
            "Expired Qty",
            "Expiry Date",
            "Days Overdue",
            "Location",
          ],
          rows: filteredBatches
            .filter((b) => b.status === "Expired")
            .map((b) => [
              b.batchNumber,
              b.chemicalName,
              b.supplierName,
              `${b.availableQuantity} ${b.unit}`,
              formatDisplayDate(b.expiryDate, dateFmt),
              Math.abs(b.daysUntilExpiry),
              b.storageLocation,
            ]),
        };

      case "low-stock":
        return {
          headers: [
            "Code",
            "Chemical Name",
            "Category",
            "Eligible Stock",
            "Minimum Level",
            "Deficit",
            "Status",
          ],
          rows: filteredChemicals
            .filter(
              (c) =>
                !c.isArchived &&
                (c.status === "Low Stock" || c.status === "Out of Stock")
            )
            .map((c) => [
              c.code,
              c.name,
              c.category,
              `${c.eligibleStock} ${c.unit}`,
              `${c.minStockLevel} ${c.unit}`,
              `${Math.max(0, Number((c.minStockLevel - c.eligibleStock).toFixed(2)))} ${c.unit}`,
              c.status,
            ]),
        };

      case "monthly-consumption": {
        const map = new Map<
          string,
          { month: string; chemical: string; code: string; qty: number; unit: string; txCount: number }
        >();
        for (const tx of filteredTransactions) {
          if (tx.type !== "STOCK_OUT" || tx.approvalStatus !== "Approved") continue;
          const mk = getMonthKey(tx.transactionDate);
          const key = `${mk}-${tx.chemicalId}`;
          const cur = map.get(key) ?? {
            month: formatMonthLabel(mk),
            chemical: tx.chemicalName,
            code: tx.chemicalCode,
            qty: 0,
            unit: tx.unit,
            txCount: 0,
          };
          cur.qty = Number((cur.qty + Math.abs(tx.quantityDelta)).toFixed(2));
          cur.txCount += 1;
          map.set(key, cur);
        }
        return {
          headers: ["Month", "Chemical Code", "Chemical Name", "Total Issued", "Unit", "Issues Count"],
          rows: Array.from(map.values()).map((r) => [
            r.month,
            r.code,
            r.chemical,
            r.qty,
            r.unit,
            r.txCount,
          ]),
        };
      }

      case "stock-in-out":
        return {
          headers: [
            "Txn Code",
            "Date",
            "Type",
            "Chemical",
            "Batch",
            "Qty Change",
            "Balance After",
            "Employee",
          ],
          rows: filteredTransactions
            .filter((t) => t.type === "STOCK_IN" || t.type === "STOCK_OUT")
            .map((t) => [
              t.transactionCode,
              formatDisplayDate(t.transactionDate, dateFmt),
              t.type.replace("_", " "),
              t.chemicalName,
              t.batchNumber,
              `${t.quantityDelta > 0 ? "+" : ""}${t.quantityDelta} ${t.unit}`,
              `${t.quantityAfter} ${t.unit}`,
              t.performedByName,
            ]),
        };

      case "supplier-report":
        return {
          headers: [
            "Supplier Code",
            "Supplier Name",
            "Contact Person",
            "Phone",
            "Chemicals Supplied",
            "Total Batches",
            "Active Batches",
            "Last Delivery",
            "Status",
          ],
          rows: suppliers
            .filter((s) => supplierFilter === "ALL" || s.id === supplierFilter)
            .map((s) => [
              s.code,
              s.name,
              s.contactPerson,
              s.phone,
              s.chemicalsSuppliedCount,
              s.totalBatchesDelivered,
              s.activeBatchesCount,
              formatDisplayDate(s.lastDeliveryDate, dateFmt),
              s.status,
            ]),
        };

      case "chemical-usage-history":
        return {
          headers: [
            "Date",
            "Txn Code",
            "Chemical",
            "Batch",
            "Qty Issued",
            "Usage Purpose",
            "Department / Unit",
            "Issued To",
          ],
          rows: filteredTransactions
            .filter((t) => t.type === "STOCK_OUT")
            .map((t) => [
              formatDisplayDate(t.transactionDate, dateFmt),
              t.transactionCode,
              t.chemicalName,
              t.batchNumber,
              `${Math.abs(t.quantityDelta)} ${t.unit}`,
              t.usagePurpose ?? "—",
              t.departmentOrLocation ?? "—",
              t.issuedTo ?? "—",
            ]),
        };

      case "stock-adjustment":
        return {
          headers: [
            "Date",
            "Txn Code",
            "Chemical",
            "Batch",
            "Before → After",
            "Variance",
            "Reason",
            "Approval Status",
            "Requested By",
          ],
          rows: filteredTransactions
            .filter((t) => t.type === "ADJUSTMENT")
            .map((t) => [
              formatDisplayDate(t.transactionDate, dateFmt),
              t.transactionCode,
              t.chemicalName,
              t.batchNumber,
              `${t.quantityBefore} → ${t.quantityAfter} ${t.unit}`,
              `${t.quantityDelta >= 0 ? "+" : ""}${t.quantityDelta} ${t.unit}`,
              t.adjustmentReason ?? "—",
              t.approvalStatus,
              t.performedByName,
            ]),
        };
    }
  }, [
    selectedReport,
    filteredChemicals,
    filteredBatches,
    filteredTransactions,
    suppliers,
    supplierFilter,
    settings.expiryThresholds.advisoryDays,
    dateFmt,
  ]);

  const handleExportExcel = async () => {
    if (!isMockMode) {
      try {
        const blob = await reportService.exportReport(selectedReport, "csv", {
          date_from: dateFrom,
          date_to: dateTo,
          chemical: chemicalFilter,
          category: categoryFilter,
          supplier: supplierFilter,
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `reagentflow-${selectedReport}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        addToast({
          title: "Excel / CSV Export Downloaded",
          description: `${activeDefinition.title} exported from server.`,
          variant: "success",
        });
      } catch (err) {
        addToast({
          title: "Export Failed",
          description:
            err instanceof Error ? err.message : "Unable to export report from server.",
          variant: "error",
        });
      }
      return;
    }

    exportRowsToCsv(
      `reagentflow-${selectedReport}`,
      reportModel.headers,
      reportModel.rows
    );
    addToast({
      title: "Excel / CSV Export Downloaded",
      description: `${activeDefinition.title} (${reportModel.rows.length} rows) exported.`,
      variant: "success",
    });
  };

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <PageHeader
          title={t("reports.title")}
          description={t("reports.description")}
          actions={
            <>
              <Button variant="outline" size="sm" onClick={handleExportExcel}>
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                Export to Excel (CSV)
              </Button>
              <Button variant="default" size="sm" onClick={handlePrintPdf}>
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Export PDF / Print
              </Button>
            </>
          }
        />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Report Selector List */}
          <Card className="no-print lg:col-span-4 xl:col-span-3">
            <CardHeader>
              <CardTitle>Available Reports (10)</CardTitle>
              <CardDescription>Select a standard QC report template</CardDescription>
            </CardHeader>
            <CardContent className="p-2">
              <ul className="space-y-1">
                {REPORT_DEFINITIONS.map((rep) => {
                  const isActive = rep.id === selectedReport;
                  return (
                    <li key={rep.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedReport(rep.id)}
                        className={`w-full rounded-md px-3 py-2 text-left transition-colors cursor-pointer ${
                          isActive
                            ? "bg-[#0f2942] text-white"
                            : "text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold">{rep.title}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] ${
                              isActive
                                ? "bg-white/15 text-white"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {rep.category}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>

          {/* Filters + Report Preview */}
          <div className="space-y-4 lg:col-span-8 xl:col-span-9">
            <Card className="no-print">
              <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-5">
                <div>
                  <Label htmlFor="rep-from">Date From</Label>
                  <Input
                    id="rep-from"
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="rep-to">Date To</Label>
                  <Input
                    id="rep-to"
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="rep-chem">Chemical</Label>
                  <Select
                    id="rep-chem"
                    value={chemicalFilter}
                    onChange={(e) => setChemicalFilter(e.target.value)}
                  >
                    <option value="ALL">All Chemicals</option>
                    {chemicals.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="rep-cat">Category</Label>
                  <Select
                    id="rep-cat"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                  >
                    <option value="ALL">All Categories</option>
                    {settings.chemicalCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="rep-sup">Supplier</Label>
                  <Select
                    id="rep-sup"
                    value={supplierFilter}
                    onChange={(e) => setSupplierFilter(e.target.value)}
                  >
                    <option value="ALL">All Suppliers</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card className="print-container">
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 space-y-0">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {settings.company.companyName} · {settings.company.facilityCode}
                  </p>
                  <CardTitle className="mt-0.5 text-base">
                    {activeDefinition.title}
                  </CardTitle>
                  <CardDescription>{activeDefinition.description}</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="navy">{reportModel.rows.length} rows</Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="no-print"
                    onClick={handleExportExcel}
                    title="Download CSV"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="p-0">
                {reportModel.rows.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No records match the selected report parameters.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-600">
                        <tr>
                          {reportModel.headers.map((h) => (
                            <th key={h} className="px-4 py-2.5">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {reportModel.rows.map((row, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/70">
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="px-4 py-2.5 text-slate-700">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
