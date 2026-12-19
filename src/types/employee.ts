import { AccountStatus, UserRole } from "./auth";

export interface Employee {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  username: string;
  department: string;
  designation: string;
  role: UserRole;
  status: AccountStatus;
  isEmailVerified?: boolean;
  approvalStatus?: "PENDING_EMAIL" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED";
  phone?: string;
  joinedDate: string;
  lastActiveAt?: string;
}

export interface EmployeeFormValues {
  employeeId: string;
  fullName: string;
  email: string;
  username: string;
  department: string;
  designation: string;
  role: UserRole;
  status: AccountStatus;
  phone?: string;
}
