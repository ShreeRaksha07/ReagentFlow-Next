"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeftRight,
  Clock,
  FlaskConical,
  Layers,
  PackageCheck,
  Plus,
  ShieldX,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useInventory } from "@/lib/store/inventory-context";
import { PageHeader } from "@/components/shared/states";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form-controls";
import {
  CategoryDistributionPoint,
  DashboardCharts,
  MonthlyByChemicalResult,
  MonthlyStockFlowPoint,
  StatusDistributionPoint,
} from "@/components/dashboard/dashboard-charts";
import {
  DashboardSections,
  FrequentChemicalRow,
} from "@/components/dashboard/dashboard-sections";
import {
  diffDays,
  formatMonthLabel,
  getMonthKey,
  getTodayIso,
  getYearStartIso,
} from "@/lib/utils/date";
import { useLanguage } from "@/lib/i18n/language-context";

type DateRangeOption = "30d" | "90d" | "180d" | "ytd" | "all";

const SERIES_COLORS = ["#0f2942", "#15803d", "#0369a1", "#d97706"];

export default function DashboardPage() {
  const {
    chemicals,
    batches,
    transactions,
    auditLogs,
    settings,
    permissions,
    isHydrated,
  } = useInventory();
  const { t } = useLanguage();

  const [dateRange, setDateRange] = useState<DateRangeOption>(
    settings.employeePreferences.defaultDashboardRange
  );
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");

  const filteredChemicals = useMemo(() => {
    return chemicals.filter(
      (c) => selectedCategory === "ALL" || c.category === selectedCategory
    );
  }, [chemicals, selectedCategory]);

  const filteredChemicalIds = useMemo(
    () => new Set(filteredChemicals.map((c) => c.id)),
    [filteredChemicals]
  );

  const filteredBatches = useMemo(() => {
    return batches.filter((b) => filteredChemicalIds.has(b.chemicalId));
  }, [batches, filteredChemicalIds]);

  const filteredTransactions = useMemo(() => {
    if (!isHydrated) return [];
    const todayIso = getTodayIso();
    const yearStartIso = getYearStartIso();
    return transactions.filter((tx) => {
      if (!filteredChemicalIds.has(tx.chemicalId)) return false;
      if (dateRange === "all") return true;
      if (dateRange === "ytd") return tx.transactionDate >= yearStartIso;
      const days = dateRange === "30d" ? 30 : dateRange === "90d" ? 90 : 180;
      const age = diffDays(tx.transactionDate, todayIso);
      return age >= 0 && age <= days;
    });
  }, [transactions, filteredChemicalIds, dateRange, isHydrated]);

  // 6 Summary KPIs derived directly from centralized store
  const metrics = useMemo(() => {
    const activeRegistered = filteredChemicals.filter((c) => !c.isArchived);
    const totalRegistered = activeRegistered.length;
    const totalActiveBatches = filteredBatches.filter(
      (b) => b.status === "Active" || b.status === "Expiring Soon"
    ).length;
    const totalEligibleStock = Number(
      activeRegistered.reduce((sum, c) => sum + c.eligibleStock, 0).toFixed(1)
    );
    const totalBlockedStock = Number(
      activeRegistered
        .reduce((sum, c) => sum + c.quarantinedStock + c.expiredStock, 0)
        .toFixed(1)
    );
    const lowStockCount = activeRegistered.filter(
      (c) => c.status === "Low Stock" || c.status === "Out of Stock"
    ).length;
    const expiringSoonBatches = filteredBatches.filter(
      (b) => b.status === "Expiring Soon"
    ).length;
    const expiredBatches = filteredBatches.filter(
      (b) => b.status === "Expired"
    ).length;

    return {
      totalRegistered,
      totalActiveBatches,
      totalEligibleStock,
      totalBlockedStock,
      lowStockCount,
      expiringSoonBatches,
      expiredBatches,
    };
  }, [filteredChemicals, filteredBatches]);

  // Chart 1 & 2: Monthly Stock-In vs Stock-Out + Consumption Trend
  const monthlyFlow = useMemo<MonthlyStockFlowPoint[]>(() => {
    const map = new Map<string, { stockIn: number; stockOut: number }>();
    for (const tx of filteredTransactions) {
      if (tx.approvalStatus !== "Approved") continue;
      const mk = getMonthKey(tx.transactionDate);
      const entry = map.get(mk) ?? { stockIn: 0, stockOut: 0 };
      if (tx.type === "STOCK_IN") entry.stockIn += tx.quantityDelta;
      if (tx.type === "STOCK_OUT") entry.stockOut += Math.abs(tx.quantityDelta);
      map.set(mk, entry);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([mk, val]) => ({
        month: formatMonthLabel(mk),
        stockIn: Number(val.stockIn.toFixed(1)),
        stockOut: Number(val.stockOut.toFixed(1)),
      }));
  }, [filteredTransactions]);

  // Chart 3: Chemical Category Distribution
  const categoryDistribution = useMemo<CategoryDistributionPoint[]>(() => {
    const map = new Map<string, { count: number; eligibleStock: number }>();
    for (const c of filteredChemicals) {
      if (c.isArchived) continue;
      const cur = map.get(c.category) ?? { count: 0, eligibleStock: 0 };
      cur.count += 1;
      cur.eligibleStock += c.eligibleStock;
      map.set(c.category, cur);
    }
    return Array.from(map.entries()).map(([name, val]) => ({
      name,
      count: val.count,
      eligibleStock: Number(val.eligibleStock.toFixed(1)),
    }));
  }, [filteredChemicals]);

  // Chart 4: Inventory Status Distribution
  const statusDistribution = useMemo<StatusDistributionPoint[]>(() => {
    const counts = {
      Healthy: 0,
      "Low Stock": 0,
      "Out of Stock": 0,
      Archived: 0,
    };
    for (const c of filteredChemicals) {
      counts[c.status] += 1;
    }
    return [
      { status: "Healthy", count: counts.Healthy, color: "#15803d" },
      { status: "Low Stock", count: counts["Low Stock"], color: "#d97706" },
      { status: "Out of Stock", count: counts["Out of Stock"], color: "#dc2626" },
      { status: "Archived", count: counts.Archived, color: "#64748b" },
    ];
  }, [filteredChemicals]);

  // Chart 5 & Frequently Consumed list
  const { monthlyByChemical, frequentlyConsumed } = useMemo<{
    monthlyByChemical: MonthlyByChemicalResult;
    frequentlyConsumed: FrequentChemicalRow[];
  }>(() => {
    const chemTotals = new Map<string, FrequentChemicalRow>();
    const monthSet = new Set<string>();

    for (const tx of filteredTransactions) {
      if (tx.type !== "STOCK_OUT" || tx.approvalStatus !== "Approved") continue;
      monthSet.add(getMonthKey(tx.transactionDate));
      const existing = chemTotals.get(tx.chemicalId) ?? {
        chemicalId: tx.chemicalId,
        name: tx.chemicalName,
        code: tx.chemicalCode,
        unit: tx.unit,
        totalConsumed: 0,
        txCount: 0,
      };
      existing.totalConsumed = Number(
        (existing.totalConsumed + Math.abs(tx.quantityDelta)).toFixed(2)
      );
      existing.txCount += 1;
      chemTotals.set(tx.chemicalId, existing);
    }

    const sortedFrequent = Array.from(chemTotals.values()).sort(
      (a, b) => b.totalConsumed - a.totalConsumed
    );
    const top4 = sortedFrequent.slice(0, 4);
    const topIds = new Set(top4.map((c) => c.chemicalId));

    const months = Array.from(monthSet).sort((a, b) => a.localeCompare(b));
    const data = months.map((mk) => {
      const row: Record<string, string | number> = { month: formatMonthLabel(mk) };
      for (const c of top4) row[c.code] = 0;
      for (const tx of filteredTransactions) {
        if (
          tx.type === "STOCK_OUT" &&
          tx.approvalStatus === "Approved" &&
          getMonthKey(tx.transactionDate) === mk &&
          topIds.has(tx.chemicalId)
        ) {
          row[tx.chemicalCode] = Number(
            (Number(row[tx.chemicalCode] ?? 0) + Math.abs(tx.quantityDelta)).toFixed(1)
          );
        }
      }
      return row;
    });

    const series = top4.map((c, idx) => ({
      key: c.code,
      name: c.name.split(" (")[0].slice(0, 22),
      color: SERIES_COLORS[idx % SERIES_COLORS.length],
    }));

    return {
      monthlyByChemical: { data, series },
      frequentlyConsumed: sortedFrequent.slice(0, 5),
    };
  }, [filteredTransactions]);

  const criticalExpiryBatches = useMemo(() => {
    return [...filteredBatches]
      .filter(
        (b) =>
          b.availableQuantity > 0 &&
          (b.status === "Expired" || b.status === "Expiring Soon")
      )
      .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry)
      .slice(0, 5);
  }, [filteredBatches]);

  const lowStockChemicals = useMemo(() => {
    return filteredChemicals
      .filter(
        (c) => !c.isArchived && (c.status === "Low Stock" || c.status === "Out of Stock")
      )
      .slice(0, 5);
  }, [filteredChemicals]);

  const recentlyAddedChemicals = useMemo(() => {
    return [...filteredChemicals]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5);
  }, [filteredChemicals]);

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title={t("dashboard.title")}
          description={t("dashboard.description")}
          actions={
            <>
              <Select
                aria-label="Filter dashboard date range"
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value as DateRangeOption)}
                className="w-40"
              >
                <option value="30d">{t("dashboard.last30")}</option>
                <option value="90d">{t("dashboard.last3")}</option>
                <option value="180d">{t("dashboard.last6")}</option>
                <option value="ytd">{t("dashboard.ytd")}</option>
                <option value="all">{t("dashboard.allTime")}</option>
              </Select>
              <Select
                aria-label="Filter dashboard category"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-52"
              >
                <option value="ALL">{t("dashboard.allCategories")}</option>
                {settings.chemicalCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </Select>
              {permissions.canPerformStockOut && (
                <Link href="/stock?tab=out">
                  <Button variant="default" size="sm">
                    <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("dashboard.issueStock")}
                  </Button>
                </Link>
              )}
              {permissions.canRegisterBatches && (
                <Link href="/batches?action=new">
                  <Button variant="outline" size="sm">
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("dashboard.registerBatch")}
                  </Button>
                </Link>
              )}
            </>
          }
        />

        {/* 6 KPI Summary Cards */}
        <section aria-label="Inventory Key Metrics" className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {t("dashboard.registeredChemicals")}
                </span>
                <FlaskConical className="h-4 w-4 text-[#0f2942]" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {metrics.totalRegistered}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Active master records
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {t("dashboard.activeBatches")}
                </span>
                <Layers className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {metrics.totalActiveBatches}
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-700">
                Eligible for FEFO issue
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {t("dashboard.eligibleStock")}
                </span>
                <PackageCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {metrics.totalEligibleStock}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                +{metrics.totalBlockedStock} quarantined/expired
              </p>
            </CardContent>
          </Card>

          <Card className={metrics.lowStockCount > 0 ? "border-amber-200" : undefined}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {t("dashboard.lowStock")}
                </span>
                <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold text-amber-700">
                {metrics.lowStockCount}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                At or below min threshold
              </p>
            </CardContent>
          </Card>

          <Card className={metrics.expiringSoonBatches > 0 ? "border-amber-200" : undefined}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {t("dashboard.expiringSoon")}
                </span>
                <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold text-amber-700">
                {metrics.expiringSoonBatches}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Within {settings.expiryThresholds.advisoryDays} days
              </p>
            </CardContent>
          </Card>

          <Card className={metrics.expiredBatches > 0 ? "border-red-200" : undefined}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {t("dashboard.expired")}
                </span>
                <ShieldX className="h-4 w-4 text-red-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold text-red-700">
                {metrics.expiredBatches}
              </p>
              <p className="mt-0.5 text-[11px] text-red-600">
                Blocked from normal issue
              </p>
            </CardContent>
          </Card>
        </section>

        {/* 5 Recharts Visualizations */}
        <DashboardCharts
          monthlyFlow={monthlyFlow}
          categoryDistribution={categoryDistribution}
          statusDistribution={statusDistribution}
          monthlyByChemical={monthlyByChemical}
        />

        {/* 6 Operational Lists */}
        <DashboardSections
          criticalExpiryBatches={criticalExpiryBatches}
          lowStockChemicals={lowStockChemicals}
          recentTransactions={filteredTransactions.slice(0, 6)}
          recentlyAddedChemicals={recentlyAddedChemicals}
          frequentlyConsumed={frequentlyConsumed}
          recentActivity={auditLogs.slice(0, 6)}
          settings={settings}
        />
      </div>
    </AppShell>
  );
}
