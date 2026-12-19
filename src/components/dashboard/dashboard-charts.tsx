"use client";

import React, { useSyncExternalStore } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useLanguage } from "@/lib/i18n/language-context";

export interface MonthlyStockFlowPoint {
  month: string;
  stockIn: number;
  stockOut: number;
}

export interface CategoryDistributionPoint {
  name: string;
  count: number;
  eligibleStock: number;
}

export interface StatusDistributionPoint {
  status: string;
  count: number;
  color: string;
}

export interface MonthlyByChemicalResult {
  data: Record<string, string | number>[];
  series: { key: string; name: string; color: string }[];
}

const PIE_COLORS = [
  "#0f2942",
  "#15803d",
  "#0369a1",
  "#d97706",
  "#475569",
  "#0d9488",
  "#64748b",
];

const emptySubscribe = () => () => {};

function ChartMountGuard({ children }: { children: React.ReactNode }) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  if (!mounted) {
    return <div className="h-64 w-full animate-pulse rounded bg-slate-100" />;
  }
  return <div className="h-64 w-full min-w-0">{children}</div>;
}

export function DashboardCharts({
  monthlyFlow,
  categoryDistribution,
  statusDistribution,
  monthlyByChemical,
}: {
  monthlyFlow: MonthlyStockFlowPoint[];
  categoryDistribution: CategoryDistributionPoint[];
  statusDistribution: StatusDistributionPoint[];
  monthlyByChemical: MonthlyByChemicalResult;
}) {
  const { t } = useLanguage();
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* 1. Monthly Stock-In vs Stock-Out */}
      <Card className="xl:col-span-6">
        <CardHeader>
          <CardTitle>{t("dashboard.chart.stockFlow")}</CardTitle>
          <CardDescription>{t("dashboard.chart.stockFlowDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ChartMountGuard>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyFlow} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip
                  contentStyle={{
                    fontSize: "12px",
                    borderRadius: "8px",
                    borderColor: "#cbd5e1",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar
                  dataKey="stockIn"
                  name={t("dashboard.chart.stockIn")}
                  fill="#0f2942"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="stockOut"
                  name={t("dashboard.chart.stockOut")}
                  fill="#15803d"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </ChartMountGuard>
        </CardContent>
      </Card>

      {/* 2. Chemical Consumption Trends */}
      <Card className="xl:col-span-6">
        <CardHeader>
          <CardTitle>{t("dashboard.chart.consumption")}</CardTitle>
          <CardDescription>{t("dashboard.chart.consumptionDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ChartMountGuard>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyFlow} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="consumptionFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0f2942" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0f2942" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip
                  contentStyle={{
                    fontSize: "12px",
                    borderRadius: "8px",
                    borderColor: "#cbd5e1",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="stockOut"
                  name={t("dashboard.chart.totalConsumed")}
                  stroke="#0f2942"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#consumptionFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartMountGuard>
        </CardContent>
      </Card>

      {/* 3. Chemical Category Distribution */}
      <Card className="xl:col-span-4">
        <CardHeader>
          <CardTitle>{t("dashboard.chart.category")}</CardTitle>
          <CardDescription>{t("dashboard.chart.categoryDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ChartMountGuard>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryDistribution}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={48}
                  outerRadius={78}
                  paddingAngle={2}
                >
                  {categoryDistribution.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={PIE_COLORS[idx % PIE_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    fontSize: "12px",
                    borderRadius: "8px",
                    borderColor: "#cbd5e1",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
              </PieChart>
            </ResponsiveContainer>
          </ChartMountGuard>
        </CardContent>
      </Card>

      {/* 4. Inventory Status Distribution */}
      <Card className="xl:col-span-4">
        <CardHeader>
          <CardTitle>{t("dashboard.chart.status")}</CardTitle>
          <CardDescription>{t("dashboard.chart.statusDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ChartMountGuard>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={statusDistribution}
                layout="vertical"
                margin={{ top: 8, right: 18, left: 16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis
                  type="category"
                  dataKey="status"
                  width={88}
                  tick={{ fontSize: 11, fill: "#334155" }}
                />
                <Tooltip
                  contentStyle={{
                    fontSize: "12px",
                    borderRadius: "8px",
                    borderColor: "#cbd5e1",
                  }}
                />
                <Bar dataKey="count" name={t("dashboard.chart.chemicals")} radius={[0, 4, 4, 0]}>
                  {statusDistribution.map((entry) => (
                    <Cell key={entry.status} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartMountGuard>
        </CardContent>
      </Card>

      {/* 5. Monthly Consumption by Chemical */}
      <Card className="xl:col-span-4">
        <CardHeader>
          <CardTitle>{t("dashboard.chart.monthlyChemical")}</CardTitle>
          <CardDescription>{t("dashboard.chart.monthlyChemicalDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ChartMountGuard>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyByChemical.data}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip
                  contentStyle={{
                    fontSize: "12px",
                    borderRadius: "8px",
                    borderColor: "#cbd5e1",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                {monthlyByChemical.series.map((s) => (
                  <Bar
                    key={s.key}
                    dataKey={s.key}
                    name={s.name}
                    stackId="chem"
                    fill={s.color}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </ChartMountGuard>
        </CardContent>
      </Card>
    </div>
  );
}
