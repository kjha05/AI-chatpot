import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { tokenStore } from "@/lib/api";

function SessionProbe() {
  const { loading, sessionError, user } = useAuth();
  if (loading) return <span>loading</span>;
  return (
    <span>
      {sessionError ? "session-error" : user ? "signed-in" : "signed-out"}
    </span>
  );
}

function storeSession() {
  tokenStore.set("access-token", "refresh-token");
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("AuthProvider bootstrap", () => {
  beforeEach(() => {
    localStorage.clear();
    storeSession();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    tokenStore.clear();
  });

  it("keeps the session after a transient 429 from /auth/me", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) =>
      jsonResponse(429, {
        error: { code: "rate_limited", message: "Too many requests. Please wait a moment and try again." },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <SessionProbe />
      </AuthProvider>,
    );

    expect(await screen.findByText("session-error")).toBeInTheDocument();
    expect(tokenStore.access).toBe("access-token");
    expect(tokenStore.refresh).toBe("refresh-token");
    // /auth/me only: a 429 must not trigger a refresh that could clear tokens.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("/api/v1/auth/me");
  });

  it("keeps the session after a network failure on /auth/me", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) => {
      throw new TypeError("Failed to fetch");
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <SessionProbe />
      </AuthProvider>,
    );

    expect(await screen.findByText("session-error")).toBeInTheDocument();
    expect(tokenStore.access).toBe("access-token");
    expect(tokenStore.refresh).toBe("refresh-token");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("clears the session when /auth/me rejects the credentials", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(401, { error: { code: "unauthorized", message: "Not authenticated." } })),
    );

    render(
      <AuthProvider>
        <SessionProbe />
      </AuthProvider>,
    );

    expect(await screen.findByText("signed-out")).toBeInTheDocument();
    expect(tokenStore.access).toBeNull();
    expect(tokenStore.refresh).toBeNull();
  });
});
