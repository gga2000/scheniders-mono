import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
vi.mock("@supabase/supabase-js", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@supabase/supabase-js")>()),
    createClient: () => ({ auth: { getUser } }),
}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/env", () => ({
    env: { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon" },
}));

import { AuthApiError, AuthSessionMissingError } from "@supabase/supabase-js";
import {
    OAuthClientTokenRefusedError,
    createSupabaseServerClientWithToken,
    verifyAccessToken,
} from "./supabase-server";

const token = (claims: Record<string, unknown>) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
const CLAUDE = token({ sub: "u1", client_id: "claude" });
const APP = token({ sub: "u1" });

beforeEach(() => {
    getUser.mockReset();
    getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
});

describe("Claude connector tokens outside /api/mcp", () => {
    it("verifyAccessToken refuses them without asking Supabase", async () => {
        expect(await verifyAccessToken(CLAUDE)).toEqual({ user: null, error: new OAuthClientTokenRefusedError().message });
        expect(getUser).not.toHaveBeenCalled();
    });

    it("the token client refuses to be built for one", () => {
        expect(() => createSupabaseServerClientWithToken(CLAUDE)).toThrow(OAuthClientTokenRefusedError);
    });

    it("/api/mcp opts in explicitly", async () => {
        expect(await verifyAccessToken(CLAUDE, { allowOAuthClient: true })).toEqual({ user: { id: "u1" }, error: null });
        expect(() => createSupabaseServerClientWithToken(CLAUDE, { allowOAuthClient: true })).not.toThrow();
    });

    it("app session tokens are unaffected", async () => {
        expect(await verifyAccessToken(APP)).toEqual({ user: { id: "u1" }, error: null });
    });
});

describe("which token failures are reported", () => {
    const fails = (error: Error) => getUser.mockResolvedValue({ data: { user: null }, error });

    it("a token whose session ended (signed out, password reset) is routine: warn, not error (SCHENIDERS-18)", async () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        fails(new AuthSessionMissingError());

        expect(await verifyAccessToken(APP)).toEqual({ user: null, error: "Auth session missing!" });
        expect(warn).toHaveBeenCalledWith("[Auth] Token verification failed:", "Auth session missing!");
        expect(error).not.toHaveBeenCalled();
        vi.restoreAllMocks();
    });

    it("an expired token is routine too", async () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        fails(new AuthApiError("invalid JWT: unable to parse or verify signature, token is expired", 403, "bad_jwt"));

        await verifyAccessToken(APP);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(error).not.toHaveBeenCalled();
        vi.restoreAllMocks();
    });

    it("any other failure is still an error report", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        fails(new AuthApiError("invalid JWT: unable to parse or verify signature, signature is invalid", 403, "bad_jwt"));

        await verifyAccessToken(APP);
        expect(error).toHaveBeenCalledTimes(1);
        vi.restoreAllMocks();
    });
});
