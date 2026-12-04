export type ReportId =
  | "current-stock"
  | "batch-wise-inventory"
  | "expiry-report"
  | "expired-chemicals"
  | "low-stock"
  | "monthly-consumption"
  | "stock-in-out"
  | "supplier-report"
  | "chemical-usage-history"
  | "stock-adjustment";

export interface ReportDefinition {
  id: ReportId;
  title: string;
  description: string;
  category: "Inventory" | "Compliance & Expiry" | "Movements" | "Procurement";
}

export interface ReportFilters {
  dateFrom: string;
  dateTo: string;
  chemicalId: string;
  category: string;
  supplierId: string;
}
