import { vi } from "vitest";

/**
 * A stand-in for the cookie-session Supabase client in route tests, for code
 * that reads the session with lib/auth/step-up.ts `readSignedInSession`: the
 * stored access token carries the claims (session id, how it signed in) and
 * `getUser` answers for the auth server.
 */

export const TEST_USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const TEST_SESSION_ID = "5b7c1d3e-9a2f-4c6b-8e1d-2f3a4b5c6d7e";

export interface TestUser {
    id: string;
    email?: string;
    app_metadata?: Record<string, unknown>;
}

export const TEST_USER: TestUser = { id: TEST_USER_ID, email: "owner@shop.iq", app_metadata: {} };

interface Claims {
    session_id: string;
    amr?: { method: string; timestamp: number }[];
}

/** An access token with these claims. Nothing here checks its signature: `getUser` stands for that. */
export function accessTokenWith(claims: Claims): string {
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    return `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: TEST_USER_ID, ...claims })}.signature`;
}

export interface SessionOptions {
    /** The signed-in user; null for no session cookie at all. */
    user?: TestUser | null;
    sessionId?: string;
    /** When this session signed in with the password, in ms; leave out for a link, QR or passkey sign-in. */
    passwordSignedInAt?: number;
}

export function fakeSessionClient({ user = TEST_USER, sessionId = TEST_SESSION_ID, passwordSignedInAt }: SessionOptions = {}) {
    const amr = passwordSignedInAt === undefined ? [{ method: "otp", timestamp: 1 }] : [{ method: "password", timestamp: Math.floor(passwordSignedInAt / 1000) }];
    const token = accessTokenWith({ session_id: sessionId, amr });
    const auth = {
        getSession: vi.fn(async () => ({ data: { session: user ? { access_token: token } : null }, error: null })),
        getUser: vi.fn(async (jwt?: string) =>
            user && jwt === token ? { data: { user }, error: null } : { data: { user: null }, error: { message: "invalid JWT" } },
        ),
        updateUser: vi.fn<(attributes: { password: string }) => Promise<{ data: { user: TestUser | null }; error: unknown }>>(async () => ({
            data: { user },
            error: null,
        })),
        signOut: vi.fn<(options: { scope: string }) => Promise<{ error: { message: string } | null }>>(async () => ({ error: null })),
    };
    return { client: { auth }, auth, token };
}
