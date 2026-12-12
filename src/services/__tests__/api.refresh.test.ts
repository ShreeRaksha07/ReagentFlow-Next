import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, it } from "node:test";

const require = createRequire(import.meta.url);
const {
  API_CONFIG,
  AUTH_SESSION_CLEARED_EVENT,
  AUTH_STORAGE_KEY,
  ApiError,
  apiRequest,
  clearStoredAuthSession,
  getStoredRefreshToken,
  getStoredToken,
  persistStoredAuthSession,
} = require("../api.ts") as typeof import("../api");

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

describe("Automatic JWT access-token refresh in apiRequest", () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  const originalUseMockData = API_CONFIG.useMockData;
  let dispatchedEvents: string[] = [];

  beforeEach(() => {
    API_CONFIG.useMockData = false;
    dispatchedEvents = [];
    const localStorage = new MemoryStorage();
    const sessionStorage = new MemoryStorage();

    (globalThis as unknown as { window: unknown }).window = {
      localStorage,
      sessionStorage,
      dispatchEvent(event: Event) {
        dispatchedEvents.push(event.type);
        return true;
      },
    };
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    (globalThis as unknown as { window: unknown }).window = originalWindow;
    API_CONFIG.useMockData = originalUseMockData;
  });

  it("refreshes access token on 401, updates storage, and retries the original request", async () => {
    persistStoredAuthSession(
      {
        accessToken: "expired-access",
        refreshToken: "valid-refresh",
        user: { id: "1", email: "lab@reagentflow.local" },
      },
      true
    );

    const calls: { url: string; auth?: string; method?: string }[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      calls.push({ url, auth: headers.Authorization, method: init?.method });

      if (url.endsWith("/auth/jwt/refresh/")) {
        return new Response(JSON.stringify({ access: "new-access" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (headers.Authorization === "Bearer expired-access") {
        return new Response(JSON.stringify({ detail: "Token expired" }), {
          status: 401,
        });
      }

      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    const result = await apiRequest<{ ok: boolean }>("/employees/", {
      method: "GET",
    });

    assert.deepEqual(result, { ok: true });
    assert.equal(getStoredToken(), "new-access");
    assert.equal(getStoredRefreshToken(), "valid-refresh");
    assert.equal(calls.length, 3);
    assert.equal(calls[0].auth, "Bearer expired-access");
    assert.ok(calls[1].url.endsWith("/auth/jwt/refresh/"));
    assert.equal(calls[2].auth, "Bearer new-access");
  });

  it("updates rotated refresh token when backend returns a new refresh token", async () => {
    persistStoredAuthSession(
      { accessToken: "old-access", refreshToken: "old-refresh" },
      false
    );

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;

      if (url.endsWith("/auth/jwt/refresh/")) {
        return new Response(
          JSON.stringify({ access: "rotated-access", refresh: "rotated-refresh" }),
          { status: 200 }
        );
      }
      if (headers.Authorization === "Bearer old-access") {
        return new Response(JSON.stringify({ detail: "Expired" }), { status: 401 });
      }
      return new Response(JSON.stringify({ id: "emp-1" }), { status: 200 });
    }) as typeof fetch;

    const data = await apiRequest<{ id: string }>("/auth/me/");
    assert.equal(data.id, "emp-1");
    assert.equal(getStoredToken(), "rotated-access");
    assert.equal(getStoredRefreshToken(), "rotated-refresh");
    assert.ok(window.sessionStorage.getItem(AUTH_STORAGE_KEY));
    assert.equal(window.localStorage.getItem(AUTH_STORAGE_KEY), null);
  });

  it("deduplicates concurrent 401 responses into a single refresh request", async () => {
    persistStoredAuthSession(
      { accessToken: "stale-access", refreshToken: "shared-refresh" },
      true
    );

    let refreshCount = 0;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;

      if (url.endsWith("/auth/jwt/refresh/")) {
        refreshCount += 1;
        await new Promise((r) => setTimeout(r, 20));
        return new Response(
          JSON.stringify({ access: "fresh-access", refresh: "fresh-refresh" }),
          { status: 200 }
        );
      }

      if (headers.Authorization === "Bearer stale-access") {
        return new Response(JSON.stringify({ detail: "Expired" }), { status: 401 });
      }

      return new Response(JSON.stringify({ url }), { status: 200 });
    }) as typeof fetch;

    const [r1, r2, r3] = await Promise.all([
      apiRequest<{ url: string }>("/chemicals/"),
      apiRequest<{ url: string }>("/batches/"),
      apiRequest<{ url: string }>("/suppliers/"),
    ]);

    assert.equal(refreshCount, 1);
    assert.ok(r1.url.endsWith("/chemicals/"));
    assert.ok(r2.url.endsWith("/batches/"));
    assert.ok(r3.url.endsWith("/suppliers/"));
  });

  it("clears session and emits cleared event when refresh fails with 401", async () => {
    persistStoredAuthSession(
      { accessToken: "stale-access", refreshToken: "blacklisted-refresh" },
      true
    );

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/auth/jwt/refresh/")) {
        return new Response(JSON.stringify({ detail: "Token is blacklisted" }), {
          status: 401,
        });
      }
      return new Response(JSON.stringify({ detail: "Unauthorized" }), { status: 401 });
    }) as typeof fetch;

    await assert.rejects(
      () => apiRequest("/employees/"),
      (err: unknown) => err instanceof ApiError && err.status === 401
    );

    assert.equal(getStoredToken(), null);
    assert.equal(getStoredRefreshToken(), null);
    assert.ok(dispatchedEvents.includes(AUTH_SESSION_CLEARED_EVENT));
  });

  it("does not clear session on ordinary HTTP 500 server errors", async () => {
    persistStoredAuthSession(
      { accessToken: "valid-access", refreshToken: "valid-refresh" },
      true
    );

    let refreshCalled = false;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/auth/jwt/refresh/")) {
        refreshCalled = true;
      }
      return new Response(JSON.stringify({ detail: "Internal server error" }), {
        status: 500,
      });
    }) as typeof fetch;

    await assert.rejects(
      () => apiRequest("/chemicals/"),
      (err: unknown) => err instanceof ApiError && err.status === 500
    );

    assert.equal(refreshCalled, false);
    assert.equal(getStoredToken(), "valid-access");
    assert.equal(dispatchedEvents.length, 0);
  });

  it("prevents infinite retry loops and never refreshes the refresh endpoint", async () => {
    persistStoredAuthSession(
      { accessToken: "bad-access", refreshToken: "valid-refresh" },
      true
    );

    let apiCalls = 0;
    let refreshCalls = 0;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/auth/jwt/refresh/")) {
        refreshCalls += 1;
        return new Response(JSON.stringify({ access: "still-rejected" }), {
          status: 200,
        });
      }
      apiCalls += 1;
      return new Response(JSON.stringify({ detail: "Unauthorized" }), { status: 401 });
    }) as typeof fetch;

    await assert.rejects(
      () => apiRequest("/employees/"),
      (err: unknown) => err instanceof ApiError && err.status === 401
    );
    assert.equal(apiCalls, 2); // initial + 1 retry only
    assert.equal(refreshCalls, 1);

    // Calling /auth/jwt/refresh/ directly with 401 must not trigger another refresh
    refreshCalls = 0;
    globalThis.fetch = (async () => {
      refreshCalls += 1;
      return new Response(JSON.stringify({ detail: "Invalid refresh" }), {
        status: 401,
      });
    }) as typeof fetch;

    await assert.rejects(
      () =>
        apiRequest("/auth/jwt/refresh/", {
          method: "POST",
          body: { refresh: "bad" },
        }),
      (err: unknown) => err instanceof ApiError && err.status === 401
    );
    assert.equal(refreshCalls, 1);
  });

  it("does not trigger refresh in mock mode (NEXT_PUBLIC_USE_MOCK_DATA=true)", async () => {
    API_CONFIG.useMockData = true;
    persistStoredAuthSession(
      { accessToken: "demo-jwt-admin-emp-1", refreshToken: undefined },
      true
    );

    let refreshCalled = false;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/auth/jwt/refresh/")) {
        refreshCalled = true;
      }
      return new Response(JSON.stringify({ detail: "Unauthorized" }), { status: 401 });
    }) as typeof fetch;

    await assert.rejects(
      () => apiRequest("/employees/"),
      (err: unknown) => err instanceof ApiError && err.status === 401
    );
    assert.equal(refreshCalled, false);
    assert.equal(getStoredToken(), "demo-jwt-admin-emp-1");
  });

  it("does not enter refresh flow when request has no access token", async () => {
    let refreshCalled = false;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/auth/jwt/refresh/")) {
        refreshCalled = true;
      }
      return new Response(JSON.stringify({ detail: "Authentication credentials were not provided." }), {
        status: 401,
      });
    }) as typeof fetch;

    await assert.rejects(
      () => apiRequest("/employees/"),
      (err: unknown) => err instanceof ApiError && err.status === 401
    );

    assert.equal(refreshCalled, false);
    assert.equal(dispatchedEvents.length, 0);
  });

  it("clears local session and sends refresh token when backend logout succeeds", async () => {
    persistStoredAuthSession(
      { accessToken: "active-access", refreshToken: "active-refresh" },
      true
    );

    const logoutCalls: { auth?: string; body?: string }[] = [];
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      logoutCalls.push({ auth: headers.Authorization, body: String(init?.body ?? "") });
      return new Response(JSON.stringify({ detail: "Signed out successfully." }), {
        status: 200,
      });
    }) as typeof fetch;

    const access = getStoredToken()!;
    const refresh = getStoredRefreshToken()!;
    clearStoredAuthSession();
    await apiRequest("/auth/logout/", {
      method: "POST",
      body: { refresh },
      token: access,
    });

    assert.equal(getStoredToken(), null);
    assert.equal(getStoredRefreshToken(), null);
    assert.ok(dispatchedEvents.includes(AUTH_SESSION_CLEARED_EVENT));
    assert.equal(logoutCalls.length, 1);
    assert.equal(logoutCalls[0].auth, "Bearer active-access");
    assert.equal(logoutCalls[0].body, JSON.stringify({ refresh: "active-refresh" }));
  });

  it("clears local session even when backend logout fails", async () => {
    persistStoredAuthSession(
      { accessToken: "active-access", refreshToken: "active-refresh" },
      false
    );

    globalThis.fetch = (async () => {
      return new Response(JSON.stringify({ detail: "Service unavailable" }), {
        status: 503,
      });
    }) as typeof fetch;

    const access = getStoredToken()!;
    const refresh = getStoredRefreshToken()!;
    clearStoredAuthSession();

    await assert.rejects(
      () =>
        apiRequest("/auth/logout/", {
          method: "POST",
          body: { refresh },
          token: access,
        }),
      (err: unknown) => err instanceof ApiError && err.status === 503
    );

    assert.equal(getStoredToken(), null);
    assert.equal(getStoredRefreshToken(), null);
    assert.ok(dispatchedEvents.includes(AUTH_SESSION_CLEARED_EVENT));
  });

  it("clears local session cleanly in mock mode without calling backend logout", () => {
    API_CONFIG.useMockData = true;
    persistStoredAuthSession(
      { accessToken: "demo-jwt-staff-emp-3" },
      true
    );

    clearStoredAuthSession();

    assert.equal(getStoredToken(), null);
    assert.ok(dispatchedEvents.includes(AUTH_SESSION_CLEARED_EVENT));
  });
});
