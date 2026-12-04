import { RolePermissions, UserRole } from "@/types";

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "Admin",
  QC_MANAGER: "QC Manager",
  STAFF: "Staff",
  VIEWER: "Viewer",
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  ADMIN: "Full application administration, employee provisioning, approvals, and system configuration.",
  QC_MANAGER: "Inventory oversight, QC quarantine & adjustment approvals, reports, and audit access.",
  STAFF: "Chemical & batch registration, Stock-In, FEFO Stock-Out, and adjustment requests.",
  VIEWER: "Read-only access to inventory, batch statuses, alerts, and permitted reports.",
};

export const ROLE_PERMISSIONS: Record<UserRole, RolePermissions> = {
  ADMIN: {
    canManageChemicals: true,
    canRegisterBatches: true,
    canQuarantineBatches: true,
    canPerformStockIn: true,
    canPerformStockOut: true,
    canSubmitAdjustment: true,
    canApproveAdjustment: true,
    canManageSuppliers: true,
    canAcknowledgeAlerts: true,
    canExportReports: true,
    canManageEmployees: true,
    canViewAuditLogs: true,
    canUploadDocuments: true,
    canDeleteDocuments: true,
    canManageSettings: true,
  },
  QC_MANAGER: {
    canManageChemicals: true,
    canRegisterBatches: true,
    canQuarantineBatches: true,
    canPerformStockIn: true,
    canPerformStockOut: true,
    canSubmitAdjustment: true,
    canApproveAdjustment: true,
    canManageSuppliers: true,
    canAcknowledgeAlerts: true,
    canExportReports: true,
    canManageEmployees: false,
    canViewAuditLogs: true,
    canUploadDocuments: true,
    canDeleteDocuments: true,
    canManageSettings: false,
  },
  STAFF: {
    canManageChemicals: true,
    canRegisterBatches: true,
    canQuarantineBatches: false,
    canPerformStockIn: true,
    canPerformStockOut: true,
    canSubmitAdjustment: true,
    canApproveAdjustment: false,
    canManageSuppliers: false,
    canAcknowledgeAlerts: false,
    canExportReports: true,
    canManageEmployees: false,
    canViewAuditLogs: false,
    canUploadDocuments: true,
    canDeleteDocuments: false,
    canManageSettings: false,
  },
  VIEWER: {
    canManageChemicals: false,
    canRegisterBatches: false,
    canQuarantineBatches: false,
    canPerformStockIn: false,
    canPerformStockOut: false,
    canSubmitAdjustment: false,
    canApproveAdjustment: false,
    canManageSuppliers: false,
    canAcknowledgeAlerts: false,
    canExportReports: true,
    canManageEmployees: false,
    canViewAuditLogs: false,
    canUploadDocuments: false,
    canDeleteDocuments: false,
    canManageSettings: false,
  },
};

export function getPermissionsForRole(role?: UserRole): RolePermissions {
  if (!role) return ROLE_PERMISSIONS.VIEWER;
  return ROLE_PERMISSIONS[role];
}
