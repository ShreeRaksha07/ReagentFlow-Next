export type AuditModule =
  | "Auth"
  | "Chemicals"
  | "Batches"
  | "Stock"
  | "Suppliers"
  | "Alerts"
  | "Employees"
  | "Documents"
  | "Settings";

export type AuditAction =
  | "CREATE"
  | "UPDATE"
  | "ARCHIVE"
  | "RESTORE"
  | "STOCK_IN"
  | "STOCK_OUT"
  | "ADJUSTMENT_REQUEST"
  | "ADJUSTMENT_APPROVE"
  | "ADJUSTMENT_REJECT"
  | "QUARANTINE"
  | "RELEASE_QUARANTINE"
  | "ACKNOWLEDGE"
  | "ROLE_CHANGE"
  | "STATUS_CHANGE"
  | "UPLOAD"
  | "DELETE"
  | "LOGIN";

export interface AuditLogEntry {
  id: string;
  activityId: string;
  employeeId: string;
  employeeName: string;
  employeeRole: string;
  action: AuditAction;
  module: AuditModule;
  affectedRecord: string;
  affectedRecordId?: string;
  previousValue: string;
  updatedValue: string;
  timestamp: string;
  ipAddress?: string;
  notes?: string;
}
