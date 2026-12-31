import { describe, it, expect, vi, beforeEach, type Mock, type MockInstance } from "vitest";
import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { AuthApiError, AuthInvalidJwtError, AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { NO_CONSOLE_ACCESS, SIGNED_OUT, SIGN_IN_ENDED, isNoConsoleAccess } from "@/lib/staff-sign-in";

/**
 * The middleware decides who reaches the console. A database or auth-server
 * blip used to read as "no access": staff were sent to /login?error=forbidden
 * and API calls got 403. Now a failed check answers 503 and keeps the session.
 */

type GetUser = { data: { user: { id: string } | null }; error: unknown };
type Claims = Record<string, unknown>;
type GetClaims = { data: { claims: Claims } | null; error: unknown };
type AdminRead = {
  data: { user_id: string; admin_role: string; is_active: boolean } | null;
  error: { message: string; code?: string } | null;
  status?: number;
};

let getUser: GetUser;
/** What the local check of the session's own token answers. */
let sessionClaims: GetClaims;
/** Claims of the tokens an API call sends in its Authorization header, by token. */
let sentClaims: Record<string, Claims>;
let signOut: Mock<(options: { scope: string }) => Promise<{ error: unknown }>>;
let signOutError: unknown;
let adminRead: AdminRead;
/** Cookies the Supabase client sets, as when it refreshes the session. */
let refreshedCookies: Array<{ name: string; value: string; options: object }>;
/** What the middleware hands to Sentry (the edge config captures console.error). */
let errors: MockInstance<typeof console.error>;
/** The order in which the two Supabase reads start and the auth server answers. */
let steps: string[];
/** The access token in the session cookie. */
const COOKIE_TOKEN = "cookie-access-token";
/** The tokens the staff row reads were sent with. */
let staffReadTokens: string[];
/**
 * Held while the cookie client asks the auth server about the session: the
 * real client lets one call at a time use the session, so anything else that
 * needs it (getSession, and every database read through that client) waits
 * for the answer. Live logs showed a staff row read through that client sent
 * only once the auth server had answered.
 */
let sessionInUse: Promise<void> | null;
/** The auth server takes the question and never answers. */
let authServerSilent: boolean;

// The staff row's own client, which sends the session's token.
vi.mock("@supabase/supabase-js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@supabase/supabase-js")>()),
  createClient: (_url: string, _key: string, { accessToken }: { accessToken: () => Promise<string> }) => ({
    from: () => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => {
          steps.push("staff row read");
          staffReadTokens.push(await accessToken());
          return adminRead;
        },
      };
      return query;
    },
  }),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (
    _url: string,
    _key: string,
    { cookies }: { cookies: { setAll: (list: typeof refreshedCookies) => void } },
  ) => ({
    auth: {
      getUser: async () => {
        steps.push("auth server asked");
        let answered = () => {};
        sessionInUse = new Promise((resolve) => (answered = resolve));
        if (authServerSilent) return new Promise<never>(() => {});
        if (refreshedCookies.length > 0) cookies.setAll(refreshedCookies);
        await Promise.resolve();
        steps.push("auth server answered");
        answered();
        return getUser;
      },
      getSession: async () => {
        await sessionInUse;
        return { data: { session: { access_token: COOKIE_TOKEN } }, error: null };
      },
      getClaims: async (token?: string) => {
        if (token === undefined) return sessionClaims;
        const claims = sentClaims[token];
        return claims ? { data: { claims }, error: null } : { data: null, error: new AuthInvalidJwtError("Invalid JWT signature") };
      },
      signOut: (options: { scope: string }) => {
        cookies.setAll([{ name: "sb-session", value: "", options: { path: "/", maxAge: 0 } }]);
        return signOut(options);
      },
    },
  }),
}));

const { middleware, config } = await import("./middleware");
const { CSP_HEADER } = await import("./lib/csp");

const STAFF = { id: "11111111-1111-4111-8111-111111111111" };
const OTHER = "33333333-3333-4333-8333-333333333333";
const SESSION = "22222222-2222-4222-8222-222222222222";
const HOUR = 60 * 60 * 1000;
const call = (path: string) => middleware(new NextRequest(`https://console.test${path}`));

/** The claims of a token of `session`, signed in `hoursAgo` hours ago. */
function claimsOf(session: string, hoursAgo = 1): Claims {
  return {
    sub: STAFF.id,
    session_id: session,
    exp: Math.floor((Date.now() + HOUR) / 1000),
    amr: [{ method: "password", timestamp: Math.floor((Date.now() - hoursAgo * HOUR) / 1000) }],
  };
}

beforeEach(() => {
  getUser = { data: { user: STAFF }, error: null };
  sessionClaims = { data: { claims: claimsOf(SESSION) }, error: null };
  sentClaims = {};
  signOutError = null;
  signOut = vi.fn<(options: { scope: string }) => Promise<{ error: unknown }>>(async () => ({ error: signOutError }));
  adminRead = { data: { user_id: STAFF.id, admin_role: "super_admin", is_active: true }, error: null };
  refreshedCookies = [];
  steps = [];
  staffReadTokens = [];
  sessionInUse = null;
  authServerSilent = false;
  errors = vi.spyOn(console, "error").mockImplementation(() => {});
  errors.mockClear();
});

describe("middleware access check", () => {
  it("lets an active admin through", async () => {
    const response = await call("/merchants");
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("sends a signed-out visitor to the login page, and answers 401 on the API", async () => {
    getUser = { data: { user: null }, error: new AuthSessionMissingError() };
    expect((await call("/merchants")).headers.get("location")).toBe("https://console.test/login?next=%2Fmerchants");
    expect((await call("/api/leads")).status).toBe(401);
  });

  // Round 11: /api/auth/* skipped every check for a sign-in return route
  // nothing used. The route is gone, and no API address is open.
  it("checks the sign-in on every API address, /api/auth too", async () => {
    getUser = { data: { user: null }, error: new AuthSessionMissingError() };
    expect((await call("/api/auth/callback?code=x")).status).toBe(401);
  });

  // 3 Dec 2026: Google sends staff back to /auth/callback with a one-time
  // code and no session yet; the route trades the code for the session.
  it("lets Google's return to /auth/callback through with no sign-in, and only that address", async () => {
    getUser = { data: { user: null }, error: new AuthSessionMissingError() };
    const back = await call("/auth/callback?code=x&next=%2Fmerchants");
    expect(back.status).toBe(200);
    expect(back.headers.get("location")).toBeNull();
    expect(back.headers.get(CSP_HEADER)).toContain("nonce-");
    expect(steps).toEqual([]);
    expect((await call("/auth/callbackx?code=x")).headers.get("location")).toBe("https://console.test/login");
    const posted = await middleware(new NextRequest("https://console.test/auth/callback?code=x", { method: "POST" }));
    expect(posted.headers.get("location")).toBe("https://console.test/login");
  });

  it("treats a token the auth server rejects as signed out", async () => {
    getUser = { data: { user: null }, error: new AuthApiError("invalid JWT", 401, "bad_jwt") };
    expect((await call("/merchants")).headers.get("location")).toBe("https://console.test/login?next=%2Fmerchants");
  });

  it("sends a signed-in non-admin to the login page with forbidden, and answers 403 on the API", async () => {
    adminRead = { data: null, error: null };
    expect((await call("/merchants")).headers.get("location")).toBe("https://console.test/login?error=forbidden&next=%2Fmerchants");
    expect((await call("/api/leads")).status).toBe(403);
    adminRead = { data: { user_id: STAFF.id, admin_role: "super_admin", is_active: false }, error: null };
    expect((await call("/api/leads")).status).toBe(403);
  });

  // Round 15: the API's 403 looked like any other, so an open page whose role
  // was removed never left. It carries the mark adminFetch leaves on.
  it("marks the API's no-access 403, in the login page's words", async () => {
    adminRead = { data: { user_id: STAFF.id, admin_role: "sales", is_active: false }, error: null };
    const answer = await call("/api/leads");
    expect(isNoConsoleAccess(answer)).toBe(true);
    expect(await answer.json()).toEqual({ error: NO_CONSOLE_ACCESS });
  });

  // Speed round 1: the staff row was read only after the auth server had
  // answered, two round trips to Supabase on every page and API request. A
  // read through the cookie client still waited (the session is in use until
  // the auth server answers), so the row has a client of its own.
  it("reads the staff row while the auth server answers, one round trip instead of two", async () => {
    expect((await call("/api/leads")).status).toBe(200);
    expect(steps.indexOf("staff row read")).toBeGreaterThanOrEqual(0);
    expect(steps.indexOf("staff row read")).toBeLessThan(steps.indexOf("auth server answered"));
  });

  it("reads the staff row with the session's own token", async () => {
    expect((await call("/merchants")).status).toBe(200);
    expect(staffReadTokens).toEqual([COOKIE_TOKEN]);
  });

  it("counts a staff row only for the user the auth server named", async () => {
    adminRead = { data: { user_id: OTHER, admin_role: "super_admin", is_active: true }, error: null };
    expect(isNoConsoleAccess(await call("/api/leads"))).toBe(true);
    expect((await call("/merchants")).headers.get("location")).toBe("https://console.test/login?error=forbidden&next=%2Fmerchants");
  });

  it("does not read a staff row without a session token that checks out", async () => {
    sessionClaims = { data: null, error: new AuthInvalidJwtError("Invalid JWT signature") };
    await call("/merchants");
    expect(steps).not.toContain("staff row read");
  });

  it("answers 503, not forbidden, when the admin_users read fails", async () => {
    adminRead = { data: null, error: { message: "connection lost" } };
    const page = await call("/merchants?tab=all");
    expect(page.status).toBe(503);
    expect(page.headers.get("location")).toBeNull();
    const html = await page.text();
    expect(html).toContain("Could not check your access");
    expect(html).toContain('href="https://console.test/merchants?tab=all"');
    // Round 16: a path of "//x" alone would link to another site.
    expect(await (await call("//example.com/x")).text()).toContain('href="https://console.test//example.com/x"');

    const api = await call("/api/leads");
    expect(api.status).toBe(503);
    expect(await api.json()).toEqual({ error: "Could not check your access. Try again in a moment." });
  });

  it("answers 503, not signed out, when the auth server does not answer", async () => {
    getUser = { data: { user: null }, error: new AuthRetryableFetchError("fetch failed", 0) };
    expect((await call("/merchants")).status).toBe(503);
    expect((await call("/api/leads")).status).toBe(503);
    getUser = { data: { user: null }, error: new AuthApiError("server error", 500, "unexpected_failure") };
    expect((await call("/api/leads")).status).toBe(503);
  });

  it("answers 503 within the time a middleware has when the auth server never answers", async () => {
    vi.useFakeTimers();
    try {
      authServerSilent = true;
      const answer = call("/api/merchants");
      await vi.advanceTimersByTimeAsync(12_000);
      expect((await answer).status).toBe(503);
    } finally {
      vi.useRealTimers();
    }
  });

  it("reports each failed check to Sentry with its stage, and a plain sign-out not at all", async () => {
    adminRead = { data: null, error: { message: "connection lost" } };
    await call("/api/leads");
    adminRead = { data: { user_id: STAFF.id, admin_role: "super_admin", is_active: true }, error: null };
    getUser = { data: { user: null }, error: new AuthRetryableFetchError("fetch failed", 0) };
    await call("/merchants");
    getUser = { data: { user: null }, error: new AuthSessionMissingError() };
    await call("/merchants");

    expect(errors.mock.calls).toEqual([
      ["[middleware] Access check failed", { stage: "staff row", path: "/api/leads", message: "connection lost" }],
      ["[middleware] Access check failed", { stage: "sign-in", path: "/merchants", status: 0, message: "fetch failed" }],
    ]);
  });

  // Round 19 (SCHENIDERS-1N): the database answered 500 with an empty body,
  // and the event said only `"message": ""`.
  it("reports the answer's status and the error's code, even with an empty message", async () => {
    adminRead = { data: null, error: { message: "", code: "PGRST002" }, status: 503 };
    await call("/merchants");
    getUser = { data: { user: null }, error: new AuthApiError("server error", 500, "unexpected_failure") };
    await call("/api/leads");

    expect(errors.mock.calls).toEqual([
      ["[middleware] Access check failed", { stage: "staff row", path: "/merchants", status: 503, code: "PGRST002", message: "" }],
      [
        "[middleware] Access check failed",
        { stage: "sign-in", path: "/api/leads", status: 500, code: "unexpected_failure", message: "server error" },
      ],
    ]);
  });

  it("still shows the login page during an outage", async () => {
    adminRead = { data: null, error: { message: "connection lost" } };
    expect((await call("/login")).status).toBe(200);
  });

  it("keeps a refreshed session on every answer it builds", async () => {
    refreshedCookies = [{ name: "sb-session", value: "fresh", options: { path: "/" } }];
    adminRead = { data: null, error: { message: "connection lost" } };
    expect((await call("/api/leads")).cookies.get("sb-session")?.value).toBe("fresh");
    adminRead = { data: null, error: null };
    expect((await call("/merchants")).cookies.get("sb-session")?.value).toBe("fresh");
  });
});

describe("how long a staff sign-in lasts", () => {
  it("ends a sign-in older than 16 hours, here and on the auth server, and says why", async () => {
    sessionClaims = { data: { claims: claimsOf(SESSION, 17) }, error: null };
    const page = await call("/merchants");
    expect(page.headers.get("location")).toBe("https://console.test/login?error=expired&next=%2Fmerchants");
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    // The browser's session cookie goes with the answer.
    expect(page.cookies.get("sb-session")?.value).toBe("");

    const api = await call("/api/leads");
    expect(api.status).toBe(401);
    expect(await api.json()).toEqual({ error: "Your sign-in ended after 16 hours. Sign in again." });
  });

  it("lets a sign-in from the start of the support day through", async () => {
    sessionClaims = { data: { claims: claimsOf(SESSION, 15) }, error: null };
    expect((await call("/merchants")).status).toBe(200);
    expect(signOut).not.toHaveBeenCalled();
  });

  it("shows the login page to an ended sign-in instead of sending it back to the console", async () => {
    sessionClaims = { data: { claims: claimsOf(SESSION, 17) }, error: null };
    const login = await call("/login?error=expired");
    expect(login.status).toBe(200);
    expect(login.headers.get("location")).toBeNull();
  });

  it("still sends staff to sign in again when ending the old sign-in failed, and reports it", async () => {
    sessionClaims = { data: { claims: claimsOf(SESSION, 17) }, error: null };
    signOutError = new AuthRetryableFetchError("fetch failed", 0);
    expect((await call("/merchants")).headers.get("location")).toBe("https://console.test/login?error=expired&next=%2Fmerchants");
    expect(errors).toHaveBeenCalledWith("[middleware] Ending an old sign-in failed", { path: "/merchants", message: "fetch failed" });
  });

  it("treats a session token that does not check out as signed out", async () => {
    sessionClaims = { data: null, error: new AuthInvalidJwtError("Invalid JWT signature") };
    expect((await call("/merchants")).headers.get("location")).toBe("https://console.test/login?next=%2Fmerchants");
    expect((await call("/api/leads")).status).toBe(401);
  });

  // Round 14: an open page learns of the end from an API answer and reloads;
  // the session is gone by then, so a mark tells the login page why.
  it("marks an ended sign-in, so the page that reloads after the API's 401 is told why", async () => {
    sessionClaims = { data: { claims: claimsOf(SESSION, 17) }, error: null };
    const api = await call("/api/leads");
    expect(api.cookies.get("staff_sign_in_ended")?.value).toBe("1");

    getUser = { data: { user: null }, error: new AuthSessionMissingError() };
    const marked = (path: string) =>
      middleware(new NextRequest(`https://console.test${path}`, { headers: { cookie: "staff_sign_in_ended=1" } }));
    expect((await marked("/merchants")).headers.get("location")).toBe("https://console.test/login?error=expired&next=%2Fmerchants");
    expect((await call("/merchants")).headers.get("location")).toBe("https://console.test/login?next=%2Fmerchants");
  });

  // Round 16 (ux new 2): a save after the sign-in ended toasted "Unauthorized".
  it("tells a form's save why it was refused: the sign-in ended, or signed out", async () => {
    sessionClaims = { data: { claims: claimsOf(SESSION, 17) }, error: null };
    expect(await (await call("/api/leads")).json()).toEqual({ error: SIGN_IN_ENDED });

    getUser = { data: { user: null }, error: new AuthSessionMissingError() };
    const save = (cookie?: string) =>
      middleware(new NextRequest("https://console.test/api/leads", { method: "POST", headers: { origin: "https://console.test", ...(cookie ? { cookie } : {}) } }));
    const ended = await save("staff_sign_in_ended=1");
    expect(ended.status).toBe(401);
    expect(await ended.json()).toEqual({ error: SIGN_IN_ENDED });
    const out = await save();
    expect(out.status).toBe(401);
    expect(await out.json()).toEqual({ error: SIGNED_OUT });
  });

  it("clears the mark once staff are signed in again", async () => {
    sessionClaims = { data: { claims: claimsOf(SESSION, 1) }, error: null };
    const page = await middleware(new NextRequest("https://console.test/merchants", { headers: { cookie: "staff_sign_in_ended=1" } }));
    expect(page.status).toBe(200);
    expect(page.cookies.get("staff_sign_in_ended")?.value).toBe("");
  });

  it("answers 503 when the keys to check the token cannot be read", async () => {
    sessionClaims = { data: null, error: new AuthRetryableFetchError("fetch failed", 0) };
    expect((await call("/merchants")).status).toBe(503);
    expect((await call("/api/leads")).status).toBe(503);
  });
});

// Round 14 (Workflow new 6): staff whose sign-in had ended signed in again
// and landed on Home, not on the page they had opened.
describe("the page staff asked for", () => {
  const signedOut = () => {
    getUser = { data: { user: null }, error: new AuthSessionMissingError() };
  };
  const location = async (path: string) => (await call(path)).headers.get("location");

  it("goes to the login page with the page asked for, its own query inside it", async () => {
    signedOut();
    expect(await location("/leads/7f1c?tab=notes")).toBe("https://console.test/login?next=%2Fleads%2F7f1c%3Ftab%3Dnotes");
    expect(await location("/merchants?status=trial")).toBe("https://console.test/login?next=%2Fmerchants%3Fstatus%3Dtrial");
  });

  it("names no page for Home", async () => {
    signedOut();
    expect(await location("/")).toBe("https://console.test/login");
  });

  it("sends a signed-in admin from the login page on to the page asked for", async () => {
    expect(await location("/login?next=%2Fleads%2F7f1c%3Ftab%3Dnotes")).toBe("https://console.test/leads/7f1c?tab=notes");
  });

  it("sends a signed-in admin from the login page Home, without the login page's reason", async () => {
    expect(await location("/login?error=expired")).toBe("https://console.test/");
    expect(await location("/login?next=%2F%2Fexample.com")).toBe("https://console.test/");
  });

  it("treats only the login page itself as the login page, not an address named like it", async () => {
    // Round 17 (Workflow new 1): signed out, /login/help was let through as
    // the login page. It drew the not-found page, whose shell read got a 401
    // and reloaded it, about 1.4 times a second for as long as it was open.
    signedOut();
    expect(await location("/loginx")).toBe("https://console.test/login");
    expect(await location("/login/help")).toBe("https://console.test/login");
    expect(await location("/login-help?x=1")).toBe("https://console.test/login");
    expect((await call("/login")).status).toBe(200);
    expect(await location("/login")).toBeNull();
  });

  it("lets a signed-in admin reach the not-found page of an address named like the login page", async () => {
    expect((await call("/login/help")).status).toBe(200);
    expect(await location("/login/help")).toBeNull();
  });

  it("never sends a signed-in admin to another site through a dot segment", async () => {
    // Round 16 (Security new 1): this went to https://example.com/.
    expect(await location("/login?next=%2F..%2F%2Fexample.com")).toBe("https://console.test/");
    expect(await location("/login?error=forbidden&next=%2F.%2F%2Fexample.com")).toBe("https://console.test/");
  });
});

describe("the API's token is the session the auth server answered for", () => {
  const withToken = (token: string) =>
    middleware(new NextRequest("https://console.test/api/leads", { headers: { authorization: `Bearer ${token}` } }));

  it("lets the browser's own token through, even one refreshed since", async () => {
    sentClaims = { own: claimsOf(SESSION) };
    expect((await withToken("own")).status).toBe(200);
  });

  it("refuses a token of another session, a forged one, and an expired one", async () => {
    sentClaims = {
      other: claimsOf("33333333-3333-4333-8333-333333333333"),
      expired: { ...claimsOf(SESSION), exp: Math.floor(Date.now() / 1000) - 60 },
    };
    for (const token of ["other", "forged", "expired"]) {
      const response = await withToken(token);
      expect(response.status, token).toBe(401);
      expect(await response.json()).toEqual({ error: SIGNED_OUT });
    }
  });
});

describe("writes from other sites", () => {
  const write = (path: string, headers: Record<string, string>) =>
    middleware(new NextRequest(`https://console.test${path}`, { method: "POST", headers }));

  it("refuses an API write sent from another site, before reading the sign-in", async () => {
    getUser = { data: { user: null }, error: { message: "must not be asked" } };
    const response = await write("/api/merchants/bulk", { origin: "https://evil.example" });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "This change did not come from the staff console, so it was refused." });
  });

  it("lets an API write from the console's own pages reach the access check", async () => {
    expect((await write("/api/merchants/bulk", { origin: "https://console.test" })).status).toBe(200);
    adminRead = { data: null, error: null };
    expect((await write("/api/merchants/bulk", { origin: "https://console.test" })).status).toBe(403);
  });

  it("leaves API reads and pages to the access check", async () => {
    const read = await middleware(new NextRequest("https://console.test/api/leads", { headers: { origin: "https://evil.example" } }));
    expect(read.status).toBe(200);
    expect((await write("/merchants", { origin: "https://evil.example" })).status).toBe(200);
  });
});

/*
 * Round 15 (Reliability new 4): Vercel's scheduler calls the hourly check with
 * its secret and no staff session. The route checks the secret and fails
 * closed (lib/cron-auth.test.ts); the middleware lets only a read that carries
 * a bearer token reach it, and never reads a sign-in for it.
 */
describe("the scheduled checks", () => {
  const scheduled = (init: { method?: string; headers?: Record<string, string> } = {}) =>
    middleware(new NextRequest("https://console.test/api/cron/hourly-jobs", init));

  beforeEach(() => {
    getUser = { data: { user: null }, error: { message: "must not be asked" } };
    adminRead = { data: null, error: { message: "must not be asked" } };
  });

  it("hands the scheduler's read to the route, which checks its secret", async () => {
    const response = await scheduled({ headers: { authorization: "Bearer the-scheduler-secret" } });
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(errors).not.toHaveBeenCalled();
  });

  it("answers 401 to a read with no bearer token, and to any write", async () => {
    expect((await scheduled()).status).toBe(401);
    const write = await scheduled({
      method: "POST",
      headers: { authorization: "Bearer the-scheduler-secret", origin: "https://console.test" },
    });
    expect(write.status).toBe(401);
  });

  it("is only the /api/cron/ addresses: the rest of the API still needs a staff sign-in", async () => {
    const read = await middleware(
      new NextRequest("https://console.test/api/hourly-jobs", { headers: { authorization: "Bearer the-scheduler-secret" } }),
    );
    expect(read.status).toBe(503);
  });
});

describe("the script policy", () => {
  const nonceIn = (policy: string | null) => policy?.match(/'nonce-([A-Za-z0-9+/]+={0,2})'/)?.[1];

  it("sends a policy with a nonce of its own on every answer, and hands the same nonce to the page", async () => {
    const first = await call("/merchants");
    const second = await call("/merchants");
    const policy = first.headers.get(CSP_HEADER);
    const nonce = nonceIn(policy);

    // Enforced, not only reported.
    expect(CSP_HEADER).toBe("Content-Security-Policy");
    expect(first.headers.get("content-security-policy-report-only")).toBeNull();
    expect(policy).toContain("'strict-dynamic'");
    expect(nonce).toBeTruthy();
    expect(nonceIn(second.headers.get(CSP_HEADER))).not.toBe(nonce);
    // Forwarded to Next.js (its scripts) and to the root layout (the before-paint script).
    expect(first.headers.get("x-middleware-request-x-nonce")).toBe(nonce);
    expect(first.headers.get(`x-middleware-request-${CSP_HEADER.toLowerCase()}`)).toBe(policy);
  });

  it("replaces a nonce the browser sent", async () => {
    const response = await middleware(
      new NextRequest("https://console.test/merchants", { headers: { "x-nonce": "chosen-by-the-page" } }),
    );
    expect(response.headers.get("x-middleware-request-x-nonce")).not.toBe("chosen-by-the-page");
    expect(response.headers.get("x-middleware-request-x-nonce")).toBe(nonceIn(response.headers.get(CSP_HEADER)));
  });

  it("names Sentry's security endpoint for the browser's breach reports", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://key@o1.ingest.us.sentry.io/42");
    vi.stubEnv("VERCEL_ENV", "production");
    const endpoint = "https://o1.ingest.us.sentry.io/api/42/security/?sentry_key=key&sentry_environment=production";
    const response = await call("/merchants");
    vi.unstubAllEnvs();
    expect(response.headers.get(CSP_HEADER)).toContain(`report-uri ${endpoint}; report-to csp`);
    expect(response.headers.get("reporting-endpoints")).toBe(`csp="${endpoint}"`);
    expect((await call("/merchants")).headers.get("reporting-endpoints")).toBeNull();
  });

  it("is on the answers the middleware builds itself too", async () => {
    getUser = { data: { user: null }, error: null };
    expect((await call("/merchants")).headers.get(CSP_HEADER)).toContain("script-src");
    adminRead = { data: null, error: { message: "connection lost" } };
    getUser = { data: { user: STAFF }, error: null };
    expect((await call("/merchants")).headers.get(CSP_HEADER)).toContain("script-src");
  });
});

describe("which addresses the middleware sees", () => {
  const sees = (url: string) => unstable_doesMiddlewareMatch({ config, url });

  it("sees every console address, even one that ends like an image", () => {
    // An address ending in .png used to skip the access check and the script
    // policy, while the console still rendered the page under it.
    for (const url of ["/", "/merchants", "/merchants/abc.png", "/leads/x.svg", "/api/leads/x.jpg", "/login"]) {
      expect(sees(url), url).toBe(true);
    }
  });

  it("leaves out only built files, Vercel's own paths, the alerts worker and the phone app's link file", () => {
    const skipped = ["/_next/static/chunks/app.js", "/_next/image?url=x", "/_vercel/insights/script.js", "/favicon.ico", "/support-sw.js", "/.well-known/assetlinks.json"];
    for (const url of skipped) expect(sees(url), url).toBe(false);
  });

  it("skips those by their whole name, not by how an address starts", () => {
    // Round 12: "/favicon.icox" got no script policy and a bare 404.
    const seen = ["/favicon.icox", "/favicon.ico/x", "/faviconXico", "/_vercelx", "/_next/staticx", "/_next/imagex", "/support-sw.jsx", "/support-swXjs", "/.well-known/assetlinks.jsonx", "/x.well-known/assetlinks.json", "/.well-known/other"];
    for (const url of seen) expect(sees(url), url).toBe(true);
    expect(sees("/_vercel/x"), "/_vercel/x").toBe(false);
  });
});

describe("an encoded letter or slash in the path", () => {
  // Round 16 (Reliability new 4, Sentry SCHENIDERS-1H): Next.js answered these
  // with a 500 and an error to Sentry.
  const redirect = async (path: string) => {
    getUser = { data: { user: null }, error: { message: "must not be asked" } };
    const answer = await call(path);
    return { status: answer.status, location: answer.headers.get("location") };
  };

  it("sends the browser to the plain path first, its query kept, before any sign-in check", async () => {
    expect(await redirect("/%6Ceads?status=new")).toEqual({ status: 308, location: "https://console.test/leads?status=new" });
    expect(await redirect("/%6Cogin")).toEqual({ status: 308, location: "https://console.test/login" });
    expect(await redirect("/api%2Fhourly-jobs")).toEqual({ status: 308, location: "https://console.test/api/hourly-jobs" });
    expect(await redirect("/%61pi/cron/hourly-jobs")).toEqual({ status: 308, location: "https://console.test/api/cron/hourly-jobs" });
  });

  it("keeps the browser on the console", async () => {
    expect(await redirect("/%2F%2Fexample.com")).toEqual({ status: 308, location: "https://console.test///example.com" });
    expect(await redirect("/%5C%5Cexample.com")).toEqual({ status: 308, location: "https://console.test///example.com" });
  });

  it("leaves a plain path, and other encodings, to the usual checks", async () => {
    getUser = { data: { user: null }, error: new AuthSessionMissingError() };
    expect((await call("/merchants/%D8%A7")).headers.get("location")).toBe("https://console.test/login?next=%2Fmerchants%2F%25D8%25A7");
    expect((await call("/api/leads/a%2Fb")).status).toBe(401);
  });
});

describe("browser cache", () => {
  it("keeps API answers (phones, emails, wallets) out of the browser's cache", async () => {
    expect((await call("/api/merchants")).headers.get("cache-control")).toBe("private, no-store");
    getUser = { data: { user: null }, error: null };
    expect((await call("/api/leads")).headers.get("cache-control")).toBe("private, no-store");
  });

  it("leaves pages to Next.js, which already marks them no-store", async () => {
    expect((await call("/merchants")).headers.get("cache-control")).toBeNull();
  });
});
