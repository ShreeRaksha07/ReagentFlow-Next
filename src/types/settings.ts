export interface CompanySettings {
  companyName: string;
  facilityName: string;
  facilityCode: string;
  industry: string;
  address: string;
  qcLeadName: string;
  qcLeadEmail: string;
  emergencyPhone: string;
}

export interface ExpiryThresholds {
  advisoryDays: number; // default 90
  warningDays: number; // default 30
  criticalDays: number; // default 7
}

export interface LowStockSettings {
  enableAutoAlerts: boolean;
  defaultWarningBufferPercent: number;
  blockStockOutOnZero: boolean;
}

export interface NotificationPreferences {
  inAppExpiryAlerts: boolean;
  inAppLowStockAlerts: boolean;
  inAppPendingApprovals: boolean;
  emailDigestEnabled: boolean;
  digestFrequency: "Immediate" | "Daily" | "Weekly";
}

export interface EmployeePreferences {
  defaultDashboardRange: "30d" | "90d" | "180d" | "ytd" | "all";
  tablePageSize: number;
  dateFormat: "YYYY-MM-DD" | "DD MMM YYYY" | "MM/DD/YYYY";
}

export interface SystemSettings {
  company: CompanySettings;
  expiryThresholds: ExpiryThresholds;
  lowStock: LowStockSettings;
  notifications: NotificationPreferences;
  employeePreferences: EmployeePreferences;
  measurementUnits: string[];
  chemicalCategories: string[];
  storageLocations: string[];
}
