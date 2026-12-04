import { AuthSession, AuthUser, Employee, LoginCredentials, UserRole } from "@/types";
import { API_CONFIG, ApiError, apiRequest, getStoredRefreshToken } from "./api";
import { demoAuth } from "./demo-auth";

interface DjangoJwtCreateResponse {
  access: string;
  refresh?: string;
  user?: AuthUser;
  expiresAt?: string;
}

interface DjangoJwtRefreshResponse {
  access: string;
  refresh?: string;
}

export const authService = {
  async login(
    credentials: LoginCredentials,
    employees: Employee[] = []
  ): Promise<AuthSession> {
    if (API_CONFIG.useMockData) {
      return demoAuth.login(credentials, employees);
    }

    const tokenRes = await apiRequest<DjangoJwtCreateResponse>("/auth/jwt/create/", {
      method: "POST",
      body: {
        identifier: credentials.identifier.trim(),
        password: credentials.password,
      },
    });

    const user =
      tokenRes.user ??
      (await this.getCurrentUser(tokenRes.access));

    return {
      user,
      accessToken: tokenRes.access,
      refreshToken: tokenRes.refresh,
      expiresAt:
        tokenRes.expiresAt ?? new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString(),
    };
  },

  async loginWithDemoRole(
    role: UserRole,
    employees: Employee[]
  ): Promise<AuthSession> {
    if (!API_CONFIG.useMockData) {
      throw new ApiError(
        "Demo role sign-in is disabled when connected to the production backend.",
        403
      );
    }
    return demoAuth.loginWithRole(role, employees);
  },

  async getCurrentUser(token?: string): Promise<AuthUser> {
    if (API_CONFIG.useMockData) {
      throw new ApiError("getCurrentUser() requires the Django backend.", 400);
    }
    return apiRequest<AuthUser>("/auth/me/", { token });
  },

  async refreshToken(refresh?: string): Promise<DjangoJwtRefreshResponse> {
    if (API_CONFIG.useMockData) {
      throw new ApiError("refreshToken() requires the Django backend.", 400);
    }
    const token = refresh ?? getStoredRefreshToken();
    if (!token) {
      throw new ApiError("No refresh token available.", 401);
    }
    return apiRequest<DjangoJwtRefreshResponse>("/auth/jwt/refresh/", {
      method: "POST",
      body: { refresh: token },
    });
  },

  async logout(refresh?: string): Promise<void> {
    if (API_CONFIG.useMockData) return;
    const token = refresh ?? getStoredRefreshToken();
    if (!token) return;
    await apiRequest<void>("/auth/logout/", {
      method: "POST",
      body: { refresh: token },
    });
  },

  async requestPasswordReset(
    email: string,
    employeeId: string
  ): Promise<{ message: string }> {
    if (API_CONFIG.useMockData) {
      return demoAuth.requestPasswordReset(email, employeeId);
    }
    return apiRequest<{ message: string }>("/auth/password-reset/", {
      method: "POST",
      body: { email, employee_id: employeeId },
    });
  },
};
