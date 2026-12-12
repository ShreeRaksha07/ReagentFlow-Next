export const AUTH_STORAGE_KEY = "rf_auth_session";
export const AUTH_SESSION_CLEARED_EVENT = "rf:auth-session-cleared";

export const API_CONFIG = {
  baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1",
  useMockData: process.env.NEXT_PUBLIC_USE_MOCK_DATA !== "false",
  timeoutMs: 15000,
};

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string[]>;

  constructor(
    message: string,
    status: number = 500,
    fieldErrors?: Record<string, string[]>
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type ResponseType = "json" | "blob" | "text";

interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  headers?: Record<string, string>;
  token?: string | null;
  responseType?: ResponseType;
  _retried?: boolean;
}

export interface StoredAuthSession {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: string;
  user?: unknown;
}

function parseStoredSession(raw: string | null): StoredAuthSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredAuthSession;
    if (parsed && typeof parsed === "object" && typeof parsed.accessToken === "string") {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function readStoredAuthSession<T extends StoredAuthSession = StoredAuthSession>(): T | null {
  if (typeof window === "undefined") return null;
  try {
    const fromLocal = parseStoredSession(window.localStorage.getItem(AUTH_STORAGE_KEY));
    if (fromLocal?.accessToken) return fromLocal as T;
  } catch {
    // Ignore localStorage access errors
  }
  try {
    const fromSession = parseStoredSession(window.sessionStorage.getItem(AUTH_STORAGE_KEY));
    if (fromSession?.accessToken) return fromSession as T;
  } catch {
    // Ignore sessionStorage access errors
  }
  return null;
}

export function persistStoredAuthSession(session: StoredAuthSession, remember: boolean): void {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(session);
  try {
    if (remember) {
      window.localStorage.setItem(AUTH_STORAGE_KEY, serialized);
      window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(AUTH_STORAGE_KEY, serialized);
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearStoredAuthSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  try {
    window.dispatchEvent(new Event(AUTH_SESSION_CLEARED_EVENT));
  } catch {
    // Ignore event dispatch errors
  }
}

export function getStoredToken(): string | null {
  return readStoredAuthSession()?.accessToken ?? null;
}

export function getStoredRefreshToken(): string | null {
  return readStoredAuthSession()?.refreshToken ?? null;
}

function updateStoredTokens(accessToken: string, refreshToken?: string): void {
  if (typeof window === "undefined") return;
  try {
    const localRaw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (localRaw) {
      const parsed = JSON.parse(localRaw) as StoredAuthSession;
      window.localStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify({
          ...parsed,
          accessToken,
          ...(refreshToken ? { refreshToken } : {}),
        })
      );
      return;
    }
    const sessionRaw = window.sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (sessionRaw) {
      const parsed = JSON.parse(sessionRaw) as StoredAuthSession;
      window.sessionStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify({
          ...parsed,
          accessToken,
          ...(refreshToken ? { refreshToken } : {}),
        })
      );
    }
  } catch {
    // Ignore storage errors
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  const refresh = getStoredRefreshToken();
  if (!refresh) {
    clearStoredAuthSession();
    return null;
  }

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_CONFIG.baseUrl}/auth/jwt/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh }),
      });
      if (!res.ok) {
        // Clear session only for authentication/token errors, not transient 5xx server errors
        if (res.status === 400 || res.status === 401 || res.status === 403) {
          clearStoredAuthSession();
        }
        return null;
      }
      const data = (await res.json()) as { access?: string; refresh?: string };
      if (!data.access) {
        clearStoredAuthSession();
        return null;
      }
      updateStoredTokens(data.access, data.refresh);
      return data.access;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof Error) {
    return new ApiError(error.message, 500);
  }
  return new ApiError("An unexpected error occurred.", 500);
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const {
    method = "GET",
    body,
    headers = {},
    token,
    responseType = "json",
    _retried = false,
  } = options;
  const authToken = token ?? getStoredToken();
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_CONFIG.timeoutMs);

  try {
    const response = await fetch(`${API_CONFIG.baseUrl}${endpoint}`, {
      method,
      headers: {
        ...(!isFormData ? { "Content-Type": "application/json" } : {}),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...headers,
      },
      body:
        body === undefined
          ? undefined
          : isFormData
            ? (body as FormData)
            : JSON.stringify(body),
      signal: controller.signal,
    });

    if (
      !API_CONFIG.useMockData &&
      response.status === 401 &&
      !_retried &&
      !token &&
      Boolean(authToken) &&
      !endpoint.startsWith("/auth/jwt/") &&
      !endpoint.startsWith("/auth/register/") &&
      !endpoint.startsWith("/auth/logout/")
    ) {
      const nextToken = await refreshAccessToken();
      if (nextToken) {
        return apiRequest<T>(endpoint, {
          ...options,
          token: nextToken,
          _retried: true,
        });
      }
    }

    if (!response.ok) {
      let detail = `Request failed with status ${response.status}`;
      let fieldErrors: Record<string, string[]> | undefined;
      try {
        const errBody = await response.json();
        if (typeof errBody?.detail === "string") detail = errBody.detail;
        else if (typeof errBody?.message === "string") detail = errBody.message;
        if (typeof errBody === "object" && errBody !== null) {
          fieldErrors = errBody as Record<string, string[]>;
        }
      } catch {
        // Non-JSON error response
      }
      throw new ApiError(detail, response.status, fieldErrors);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    if (responseType === "blob") {
      return (await response.blob()) as T;
    }
    if (responseType === "text") {
      return (await response.text()) as T;
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError("Request timed out while contacting the server.", 408);
    }
    throw normalizeApiError(err);
  } finally {
    clearTimeout(timeout);
  }
}
