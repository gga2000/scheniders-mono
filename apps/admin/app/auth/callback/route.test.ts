// Google's return to the console (3 Dec 2026): the one-time code becomes the
// cookie session, and staff go on to the page they asked for, or back to the
// login page, which says the Google sign-in did not finish.
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { NextRequest } from "next/server";
import { AuthApiError } from "@supabase/supabase-js";

type CookieList = Array<{ name: string; value: string; options: object }>;
const exchange = vi.hoisted(() => ({
  error: null as AuthApiError | null,
  codes: [] as string[],
  /** The cookies the request carried when the code was exchanged. */
  sentCookies: [] as string[],
}));

vi.mock("@/lib/admin-env", () => ({ env: { NEXT_PUBLIC_SUPABASE_URL: "https://db.test", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon" } }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: (
    _url: string,
    _key: string,
    { cookies }: { cookies: { getAll: () => Array<{ name: string }>; setAll: (list: CookieList) => void } },
  ) => ({
    auth: {
      exchangeCodeForSession: async (code: string) => {
        exchange.codes.push(code);
        exchange.sentCookies = cookies.getAll().map((cookie) => cookie.name);
        if (exchange.error) return { data: { session: null, user: null }, error: exchange.error };
        cookies.setAll([{ name: "sb-db-auth-token", value: "session", options: { path: "/", httpOnly: false } }]);
        return { data: { session: {}, user: {} }, error: null };
      },
    },
  }),
}));

const { GET } = await import("./route");

const back = (query: string) =>
  GET(new NextRequest(`https://console.test/auth/callback${query}`, { headers: { cookie: "sb-db-auth-token-code-verifier=v" } }));

let errors: MockInstance<typeof console.error>;
beforeEach(() => {
  exchange.error = null;
  exchange.codes = [];
  exchange.sentCookies = [];
  errors = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => errors.mockRestore());

describe("GET /auth/callback", () => {
  it("trades the code for the session, with the browser's own PKCE cookie, and goes on to the page asked for", async () => {
    const response = await back("?code=one-time&next=%2Fmerchants%3Fstatus%3Dtrial");
    expect(exchange.codes).toEqual(["one-time"]);
    expect(exchange.sentCookies).toContain("sb-db-auth-token-code-verifier");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://console.test/merchants?status=trial");
    expect(response.cookies.get("sb-db-auth-token")?.value).toBe("session");
  });

  it("goes Home when no page was asked for, and never to another site or back here", async () => {
    expect((await back("?code=a")).headers.get("location")).toBe("https://console.test/");
    expect((await back("?code=b&next=%2F%2Fexample.com")).headers.get("location")).toBe("https://console.test/");
    expect((await back("?code=c&next=%2Fauth%2Fcallback")).headers.get("location")).toBe("https://console.test/");
  });

  it("sends staff back to the login page when Google was closed or refused", async () => {
    const response = await back("?error=access_denied&error_description=The+user+denied&next=%2Fleads");
    expect(exchange.codes).toEqual([]);
    expect(response.headers.get("location")).toBe("https://console.test/login?error=google&next=%2Fleads");
    expect(errors).not.toHaveBeenCalled();
  });

  it("sends staff back to the login page, with no session, when the code does not exchange, and reports it", async () => {
    exchange.error = new AuthApiError("invalid flow state, no valid flow state found", 404, "flow_state_not_found");
    const response = await back("?code=spent");
    expect(response.headers.get("location")).toBe("https://console.test/login?error=google");
    expect(response.cookies.get("sb-db-auth-token")).toBeUndefined();
    expect(errors).toHaveBeenCalledWith("[auth/callback] Google sign-in code not exchanged", { status: 404, code: "flow_state_not_found" });
  });
});
