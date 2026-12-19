"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Flame, PackageMinus, ShieldAlert } from "lucide-react";
import {
  AuditLogEntry,
  BatchWithDetails,
  ChemicalWithMetrics,
  StockTransactionWithDetails,
  SystemSettings,
} from "@/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BatchStatusBadge, ChemicalStatusBadge } from "@/components/shared/status-badge";
import { formatDateTime, formatDisplayDate } from "@/lib/utils/date";
import { useLanguage } from "@/lib/i18n/language-context";

export interface FrequentChemicalRow {
  chemicalId: string;
  name: string;
  code: string;
  unit: string;
  totalConsumed: number;
  txCount: number;
}

export function DashboardSections({
  criticalExpiryBatches,
  lowStockChemicals,
  recentTransactions,
  recentlyAddedChemicals,
  frequentlyConsumed,
  recentActivity,
  settings,
}: {
  criticalExpiryBatches: BatchWithDetails[];
  lowStockChemicals: ChemicalWithMetrics[];
  recentTransactions: StockTransactionWithDetails[];
  recentlyAddedChemicals: ChemicalWithMetrics[];
  frequentlyConsumed: FrequentChemicalRow[];
  recentActivity: AuditLogEntry[];
  settings: SystemSettings;
}) {
  const { t } = useLanguage();
  const dateFmt = settings.employeePreferences.dateFormat;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Critical Expiry Alerts */}
      <Card className="lg:col-span-6">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-red-600" aria-hidden="true" />
              {t("dashboard.section.expiry")}
            </CardTitle>
            <CardDescription>
              {t("dashboard.section.expiryDescription")}{" "}
              {settings.expiryThresholds.warningDays} days
            </CardDescription>
          </div>
          <Link
            href="/batches?status=Expiring+Soon"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f2942] hover:underline"
          >
            {t("dashboard.section.allBatches")}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {criticalExpiryBatches.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">
              {t("dashboard.section.noExpiry")}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {criticalExpiryBatches.map((b) => (
                <li
                  key={b.id}
                  className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/batches/${b.id}`}
                      className="truncate text-xs font-semibold text-slate-900 hover:text-[#0f2942] hover:underline"
                    >
                      {b.batchNumber} — {b.chemicalName}
                    </Link>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {b.availableQuantity} {b.unit} · {b.storageLocation} · Exp:{" "}
                      {formatDisplayDate(b.expiryDate, dateFmt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <BatchStatusBadge status={b.status} />
                    <span className="font-mono text-[10px] text-slate-500">
                      {b.daysUntilExpiry < 0
                        ? `${Math.abs(b.daysUntilExpiry)}d overdue`
                        : `${b.daysUntilExpiry}d left`}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Low Stock List */}
      <Card className="lg:col-span-6">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-1.5">
              <PackageMinus className="h-4 w-4 text-amber-600" aria-hidden="true" />
              {t("dashboard.section.lowStock")}
            </CardTitle>
            <CardDescription>
              {t("dashboard.section.lowStockDescription")}
            </CardDescription>
          </div>
          <Link
            href="/chemicals?status=Low+Stock"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f2942] hover:underline"
          >
            {t("dashboard.section.viewInventory")}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {lowStockChemicals.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">
              {t("dashboard.section.noLowStock")}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {lowStockChemicals.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/chemicals/${c.id}`}
                      className="truncate text-xs font-semibold text-slate-900 hover:text-[#0f2942] hover:underline"
                    >
                      {c.name}
                    </Link>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {c.code} · Eligible:{" "}
                      <strong className="text-slate-800">
                        {c.eligibleStock} {c.unit}
                      </strong>{" "}
                      / Min {c.minStockLevel} {c.unit}
                      {c.quarantinedStock > 0 && (
                        <span className="ml-1 text-amber-700">
                          ({c.quarantinedStock} {c.unit} quarantined)
                        </span>
                      )}
                    </p>
                  </div>
                  <ChemicalStatusBadge status={c.status} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Recent Stock Transactions */}
      <Card className="lg:col-span-6">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>{t("dashboard.section.recentTransactions")}</CardTitle>
            <CardDescription>{t("dashboard.section.recentTransactionsDescription")}</CardDescription>
          </div>
          <Link
            href="/stock"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f2942] hover:underline"
          >
            {t("dashboard.section.stockLedger")}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {recentTransactions.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">
              {t("dashboard.section.noTransactions")}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentTransactions.map((tx) => (
                <li
                  key={tx.id}
                  className="flex items-center justify-between gap-3 px-5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      {tx.chemicalName}{" "}
                      <span className="font-mono text-[11px] font-normal text-slate-500">
                        ({tx.batchNumber})
                      </span>
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      {tx.transactionCode} · {tx.performedByName} ·{" "}
                      {formatDisplayDate(tx.transactionDate, dateFmt)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={`font-mono font-semibold ${
                        tx.quantityDelta > 0
                          ? "text-emerald-700"
                          : tx.quantityDelta < 0
                            ? "text-slate-900"
                            : "text-slate-500"
                      }`}
                    >
                      {tx.quantityDelta > 0 ? "+" : ""}
                      {tx.quantityDelta} {tx.unit}
                    </span>
                    <div className="mt-0.5">
                      <Badge
                        variant={
                          tx.type === "STOCK_IN"
                            ? "success"
                            : tx.type === "STOCK_OUT"
                              ? "navy"
                              : "warning"
                        }
                      >
                        {tx.type.replace("_", " ")}
                      </Badge>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Frequently Consumed Chemicals */}
      <Card className="lg:col-span-6">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-1.5">
              <Flame className="h-4 w-4 text-[#0f2942]" aria-hidden="true" />
              {t("dashboard.section.frequent")}
            </CardTitle>
            <CardDescription>{t("dashboard.section.frequentDescription")}</CardDescription>
          </div>
          <Link
            href="/reports"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f2942] hover:underline"
          >
            {t("dashboard.section.usageReports")}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {frequentlyConsumed.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">
              {t("dashboard.section.noConsumption")}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {frequentlyConsumed.map((item) => (
                <li
                  key={item.chemicalId}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/chemicals/${item.chemicalId}`}
                      className="truncate font-semibold text-slate-900 hover:underline"
                    >
                      {item.name}
                    </Link>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {item.code} · {item.txCount} stock-out issue
                      {item.txCount === 1 ? "" : "s"}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-xs font-bold text-[#0f2942]">
                    {item.totalConsumed} {item.unit}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Recently Added Chemicals */}
      <Card className="lg:col-span-6">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>{t("dashboard.section.recentChemicals")}</CardTitle>
            <CardDescription>{t("dashboard.section.recentChemicalsDescription")}</CardDescription>
          </div>
          <Link
            href="/chemicals"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f2942] hover:underline"
          >
            {t("dashboard.section.manageMaster")}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          <ul className="divide-y divide-slate-100">
            {recentlyAddedChemicals.map((c) => (
              <li
                key={c.id}
                className="flex items-center justify-between gap-3 px-5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <Link
                    href={`/chemicals/${c.id}`}
                    className="truncate font-semibold text-slate-900 hover:underline"
                  >
                    {c.name}
                  </Link>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {c.code} · {c.category} · Added {formatDisplayDate(c.createdAt, dateFmt)}
                  </p>
                </div>
                <ChemicalStatusBadge status={c.status} />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {/* Recent Employee Activity */}
      <Card className="lg:col-span-6">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>{t("dashboard.section.recentActivity")}</CardTitle>
            <CardDescription>{t("dashboard.section.recentActivityDescription")}</CardDescription>
          </div>
          <Link
            href="/audit"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f2942] hover:underline"
          >
            {t("dashboard.section.auditLedger")}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          <ul className="divide-y divide-slate-100">
            {recentActivity.map((log) => (
              <li
                key={log.id}
                className="flex items-start justify-between gap-3 px-5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">
                    {log.employeeName}{" "}
                    <span className="font-normal text-slate-500">
                      ({log.action.replace(/_/g, " ")})
                    </span>
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-600">
                    {log.affectedRecord}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-slate-400">
                  {formatDateTime(log.timestamp)}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
