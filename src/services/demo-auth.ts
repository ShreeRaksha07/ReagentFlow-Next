import { AuthSession, AuthUser, Employee, LoginCredentials, UserRole } from "@/types";
import { ApiError } from "./api";

const DEMO_PASSWORDS: Record<string, string> = {
  ADMIN: "Admin@123",
  QC_MANAGER: "Manager@123",
  STAFF: "Staff@123",
  VIEWER: "Viewer@123",
};

/**
 * Demo-only authentication helpers for frontend development (`NEXT_PUBLIC_USE_MOCK_DATA=true`).
 * Never used when connected to the production Django JWT backend.
 */
export const demoAuth = {
  async login(
    credentials: LoginCredentials,
    employees: Employee[]
  ): Promise<AuthSession> {
    await new Promise((r) => setTimeout(r, 350));

    const identifier = credentials.identifier.trim().toLowerCase();
    const matched = employees.find(
      (emp) =>
        emp.email.toLowerCase() === identifier ||
        emp.username.toLowerCase() === identifier ||
        emp.employeeId.toLowerCase() === identifier
    );

    if (!matched) {
      throw new ApiError(
        "No employee account matches that email, username, or Employee ID.",
        401
      );
    }

    if (matched.status !== "Active") {
      throw new ApiError(
        "This employee account is deactivated. Contact your QC Administrator.",
        403
      );
    }

    if (credentials.password.length < 6) {
      throw new ApiError("Invalid credentials provided.", 401);
    }

    const user: AuthUser = {
      id: matched.id,
      employeeId: matched.employeeId,
      fullName: matched.fullName,
      email: matched.email,
      username: matched.username,
      department: matched.department,
      designation: matched.designation,
      role: matched.role,
      status: matched.status,
      lastLoginAt: new Date().toISOString(),
    };

    return {
      user,
      accessToken: `demo-jwt-${matched.role.toLowerCase()}-${matched.id}`,
      expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString(),
    };
  },

  async loginWithRole(
    role: UserRole,
    employees: Employee[]
  ): Promise<AuthSession> {
    const target = employees.find((e) => e.role === role && e.status === "Active");
    if (!target) {
      throw new ApiError(`No active demo employee found for role ${role}.`, 404);
    }
    return demoAuth.login(
      {
        identifier: target.email,
        password: DEMO_PASSWORDS[role] ?? "Demo@123",
        rememberMe: true,
      },
      employees
    );
  },

  async requestPasswordReset(
    email: string,
    employeeId: string
  ): Promise<{ message: string }> {
    await new Promise((r) => setTimeout(r, 400));
    return {
      message: `Password reset instructions have been queued for ${email} (${employeeId}). In production, Celery dispatches a time-limited reset token.`,
    };
  },
};
