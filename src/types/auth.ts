export type UserRole = "ADMIN" | "QC_MANAGER" | "STAFF" | "VIEWER";

export type AccountStatus = "Active" | "Inactive";

export interface AuthUser {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  username: string;
  department: string;
  designation: string;
  role: UserRole;
  status: AccountStatus;
  lastLoginAt?: string;
}

export interface LoginCredentials {
  identifier: string;
  password: string;
  rememberMe?: boolean;
}

export interface RegisterCredentials {
  name: string;
  email: string;
  password: string;
  department?: string;
}

export interface RegistrationResult {
  detail: string;
  emailDelivery: "sent" | "failed";
  user: AuthUser;
}

export interface EmailVerificationResult {
  detail: string;
  isEmailVerified: boolean;
  accountActive: boolean;
}

export interface ResendVerificationResult {
  detail: string;
  emailDelivery: "sent" | "failed" | "unknown";
}

export interface AuthSession {
  user: AuthUser;
  accessToken: string;
  refreshToken?: string;
  expiresAt: string;
}

export interface RolePermissions {
  canManageChemicals: boolean;
  canRegisterBatches: boolean;
  canQuarantineBatches: boolean;
  canPerformStockIn: boolean;
  canPerformStockOut: boolean;
  canSubmitAdjustment: boolean;
  canApproveAdjustment: boolean;
  canManageSuppliers: boolean;
  canAcknowledgeAlerts: boolean;
  canExportReports: boolean;
  canManageEmployees: boolean;
  canViewAuditLogs: boolean;
  canUploadDocuments: boolean;
  canDeleteDocuments: boolean;
  canManageSettings: boolean;
}
