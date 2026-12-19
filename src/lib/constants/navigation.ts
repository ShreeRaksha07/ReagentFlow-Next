import { ReportDefinition, UserRole } from "@/types";
import { TranslationKey } from "@/lib/i18n/translations";

export interface NavItemConfig {
  label: string;
  labelKey: TranslationKey;
  href: string;
  iconKey:
    | "dashboard"
    | "chemicals"
    | "batches"
    | "stock"
    | "suppliers"
    | "alerts"
    | "reports"
    | "employees"
    | "audit"
    | "documents"
    | "settings";
  roles: UserRole[];
}

export const SIDEBAR_NAV_ITEMS: NavItemConfig[] = [
  {
    label: "Dashboard",
    labelKey: "nav.dashboard",
    href: "/dashboard",
    iconKey: "dashboard",
    roles: ["ADMIN", "QC_MANAGER", "STAFF", "VIEWER"],
  },
  {
    label: "Chemical Inventory",
    labelKey: "nav.chemicals",
    href: "/chemicals",
    iconKey: "chemicals",
    roles: ["ADMIN", "QC_MANAGER", "STAFF", "VIEWER"],
  },
  {
    label: "Batch Management",
    labelKey: "nav.batches",
    href: "/batches",
    iconKey: "batches",
    roles: ["ADMIN", "QC_MANAGER", "STAFF", "VIEWER"],
  },
  {
    label: "Stock Management",
    labelKey: "nav.stock",
    href: "/stock",
    iconKey: "stock",
    roles: ["ADMIN", "QC_MANAGER", "STAFF", "VIEWER"],
  },
  {
    label: "Suppliers",
    labelKey: "nav.suppliers",
    href: "/suppliers",
    iconKey: "suppliers",
    roles: ["ADMIN", "QC_MANAGER", "STAFF", "VIEWER"],
  },
  {
    label: "Alerts & Notifications",
    labelKey: "nav.alerts",
    href: "/alerts",
    iconKey: "alerts",
    roles: ["ADMIN", "QC_MANAGER", "STAFF", "VIEWER"],
  },
  {
    label: "Reports & Analytics",
    labelKey: "nav.reports",
    href: "/reports",
    iconKey: "reports",
    roles: ["ADMIN", "QC_MANAGER", "STAFF", "VIEWER"],
  },
  {
    label: "Employee Management",
    labelKey: "nav.employees",
    href: "/employees",
    iconKey: "employees",
    roles: ["QC_MANAGER"],
  },
  {
    label: "Audit Logs",
    labelKey: "nav.audit",
    href: "/audit",
    iconKey: "audit",
    roles: ["QC_MANAGER"],
  },
  {
    label: "Documents",
    labelKey: "nav.documents",
    href: "/documents",
    iconKey: "documents",
    roles: ["ADMIN", "QC_MANAGER", "STAFF", "VIEWER"],
  },
  {
    label: "Settings",
    labelKey: "nav.settings",
    href: "/settings",
    iconKey: "settings",
    roles: ["ADMIN", "QC_MANAGER", "STAFF", "VIEWER"],
  },
];

export const REPORT_DEFINITIONS: ReportDefinition[] = [
  {
    id: "current-stock",
    title: "Current Stock Report",
    description: "Active eligible inventory levels vs minimum thresholds, quarantined & expired breakdowns.",
    category: "Inventory",
  },
  {
    id: "batch-wise-inventory",
    title: "Batch-wise Inventory Report",
    description: "Complete lot-level breakdown with FEFO ranking, storage bays, and supplier provenance.",
    category: "Inventory",
  },
  {
    id: "expiry-report",
    title: "Expiry Report",
    description: "Upcoming batch expirations segmented across 7-day, 30-day, and 90-day risk tiers.",
    category: "Compliance & Expiry",
  },
  {
    id: "expired-chemicals",
    title: "Expired Chemical Report",
    description: "All expired batches awaiting disposal or quarantine sign-off by QC.",
    category: "Compliance & Expiry",
  },
  {
    id: "low-stock",
    title: "Low Stock Report",
    description: "Chemicals below minimum threshold or out of stock requiring immediate procurement.",
    category: "Inventory",
  },
  {
    id: "monthly-consumption",
    title: "Monthly Consumption Report",
    description: "Aggregated monthly chemical usage volumes across poultry houses, hatcheries, and QC lab.",
    category: "Movements",
  },
  {
    id: "stock-in-out",
    title: "Stock-In and Stock-Out Report",
    description: "Detailed receipts and issues ledger across selected dates, categories, and suppliers.",
    category: "Movements",
  },
  {
    id: "supplier-report",
    title: "Supplier Report",
    description: "Vendor delivery counts, supplied chemicals, active lot volume, and compliance status.",
    category: "Procurement",
  },
  {
    id: "chemical-usage-history",
    title: "Chemical Usage History",
    description: "Departmental consumption log showing issued-to personnel, purpose, and batch lot.",
    category: "Movements",
  },
  {
    id: "stock-adjustment",
    title: "Stock Adjustment Report",
    description: "Variance adjustments, spills, QC sampling deductions, and approval status audit.",
    category: "Compliance & Expiry",
  },
];
