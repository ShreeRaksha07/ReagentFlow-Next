import {
  AuthSession,
  AuthUser,
  EmailVerificationResult,
  Employee,
  LoginCredentials,
  RegistrationResult,
  RegisterCredentials,
  ResendVerificationResult,
  UserRole,
} from "@/types";
import {
  API_CONFIG,
  ApiError,
  apiRequest,
  getStoredRefreshToken,
  getStoredToken,
} from "./api";
import { demoAuth } from "./demo-auth";

let logoutPromise: Promise<void> | null = null;

const DEVICE_STORAGE_KEY = "rf_device_id";

function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.localStorage.getItem(DEVICE_STORAGE_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    window.localStorage.setItem(DEVICE_STORAGE_KEY, generated);
    return generated;
  } catch {
    return "";
  }
}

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

    const deviceId = getOrCreateDeviceId();
    const tokenRes = await apiRequest<DjangoJwtCreateResponse>("/auth/jwt/create/", {
      method: "POST",
      headers: deviceId ? { "X-Device-ID": deviceId } : undefined,
      body: {
        identifier: credentials.identifier.trim(),
        password: credentials.password,
        deviceId,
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

  async register(credentials: RegisterCredentials): Promise<RegistrationResult> {
    if (API_CONFIG.useMockData) {
      throw new ApiError(
        "Self-registration requires the Django backend (set NEXT_PUBLIC_USE_MOCK_DATA=false).",
        400
      );
    }

    return apiRequest<RegistrationResult>("/auth/register/", {
      method: "POST",
      body: {
        name: credentials.name.trim(),
        email: credentials.email.trim().toLowerCase(),
        password: credentials.password,
        department: credentials.department?.trim() ?? "",
      },
    });
  },

  async verifyEmail(token: string): Promise<EmailVerificationResult> {
    if (API_CONFIG.useMockData) {
      throw new ApiError(
        "Email verification requires the Django backend (set NEXT_PUBLIC_USE_MOCK_DATA=false).",
        400
      );
    }
    return apiRequest<EmailVerificationResult>("/auth/verify-email/", {
      method: "POST",
      body: { token },
    });
  },

  async resendVerification(email: string): Promise<ResendVerificationResult> {
    if (API_CONFIG.useMockData) {
      throw new ApiError(
        "Resending verification requires the Django backend (set NEXT_PUBLIC_USE_MOCK_DATA=false).",
        400
      );
    }
    return apiRequest<ResendVerificationResult>("/auth/resend-verification/", {
      method: "POST",
      body: { email: email.trim().toLowerCase() },
    });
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

  async logout(refresh?: string, accessToken?: string): Promise<void> {
    if (API_CONFIG.useMockData) return;
    if (logoutPromise) return logoutPromise;

    const refreshToken = refresh ?? getStoredRefreshToken();
    const token = accessToken ?? getStoredToken() ?? undefined;
    if (!refreshToken || !token) return;

    logoutPromise = apiRequest<void>("/auth/logout/", {
      method: "POST",
      body: { refresh: refreshToken },
      token,
    }).finally(() => {
      logoutPromise = null;
    });

    return logoutPromise;
  },

  async requestPasswordReset(
    email: string,
    newPassword: string,
    confirmPassword: string
  ): Promise<{ message: string }> {
    if (API_CONFIG.useMockData) {
      throw new ApiError(
        "Password reset requires the Django backend.",
        400
      );
    }
    return apiRequest<{ message: string }>("/auth/password-reset/", {
      method: "POST",
      body: {
        email: email.trim().toLowerCase(),
        new_password: newPassword,
        confirm_password: confirmPassword,
      },
    });
  },
};
