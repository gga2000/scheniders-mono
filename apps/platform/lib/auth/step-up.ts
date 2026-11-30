import { createHash, randomBytes } from "node:crypto";
import { isAuthApiError, type User } from "@supabase/supabase-js";
import { z } from "zod";
import { reportOrderError } from "@/lib/order-telemetry";
import { createSupabaseServiceClient, type createSupabaseServerClient } from "@/lib/supabase-server";

/**
 * "Prove it is you again" before a signed-in session adds a passkey or sets a
 * new password (security audit 29 Nov 2026, A-03), links Google, makes
 * someone a store admin (invites one, or promotes a member; round 3, R3-01)
 * or opens the saved Prime password (S-02). A stolen session (a phished
 * computer sign-in, a shared computer) must not be able to make itself
 * permanent, nor plant an admin who outlives the owner's password reset.
 *
 * A session may do either only with one of:
 * - a step-up proof: a random token this server handed out moments ago, after
 *   it checked the account's current password or one of its passkeys. Bound
 *   to the user and to the auth server's session, good for 5 minutes, once.
 * - an email-link grant (password only): /api/auth/confirm just opened a
 *   password-reset or team-invite link on this session, which proves the
 *   inbox. Good for 30 minutes, once.
 * - a password sign-in on this very session in the last 10 minutes (its
 *   token's amr says so): the owner has just typed the password, so the
 *   "turn on fingerprint sign-in?" offer after login needs nothing more.
 *
 * Nothing the browser says counts. The token's amr cannot tell an email link
 * from a computer or passkey sign-in (all are redeemed with verifyOtp and
 * say "otp"), so the email links are recorded here, against the session id,
 * when they are opened. Table: auth_step_up_proofs (service role only).
 */

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;
type SessionClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export const STEP_UP_PROOF_SECONDS = 5 * 60;
export const EMAIL_LINK_GRANT_SECONDS = 30 * 60;
export const FRESH_PASSWORD_SIGN_IN_SECONDS = 10 * 60;

/** How a step-up proof was earned. */
export type StepUpMethod = "password" | "passkey";
/** The email links that may set a password without the old one. */
export type EmailLinkKind = "recovery" | "invite";

export const STEP_UP_REQUIRED = "step_up_required";

const claimsSchema = z.object({
    session_id: z.uuid(),
    amr: z.array(z.object({ method: z.string(), timestamp: z.number() })).optional(),
});
export type SessionClaims = z.infer<typeof claimsSchema>;

/** An access token's payload, undecoded as yet; null for a string that is no JWT. */
function tokenPayload(accessToken: string): unknown {
    const payload = accessToken.split(".")[1];
    if (!payload) return null;
    try {
        return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    } catch {
        // Not a JWT payload: there is no session to name.
        return null;
    }
}

/**
 * The claims of an access token. Decoding is not a check: call it only on a
 * token the auth server just issued, or one getUser() just accepted.
 */
export function sessionClaims(accessToken: string): SessionClaims | null {
    const claims = claimsSchema.safeParse(tokenPayload(accessToken));
    return claims.success ? claims.data : null;
}

/** When the session of these claims last signed in with the password (ms), if it ever did. */
function passwordSignedInAtOf(claims: SessionClaims): number | null {
    const passwordSteps = (claims.amr ?? []).filter((step) => step.method === "password").map((step) => step.timestamp * 1000);
    return passwordSteps.length > 0 ? Math.max(...passwordSteps) : null;
}

/** Whose proof it is: the user, on the auth server's session (the token's session_id). */
export interface StepUpSession {
    user: Pick<User, "id">;
    sessionId: string;
    /** When this session last signed in with the password (ms), if it ever did. */
    passwordSignedInAt: number | null;
}

export interface SignedInSession extends StepUpSession {
    user: User;
}

/**
 * The signed-in user of the cookie session, with its session id. The access
 * token is checked with the auth server (getUser), so its claims can be read.
 */
export async function readSignedInSession(client: SessionClient): Promise<SignedInSession | null> {
    const { data: stored } = await client.auth.getSession();
    const token = stored.session?.access_token;
    if (!token) return null;
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) return null;
    const claims = sessionClaims(token);
    if (!claims) return null;
    return { user: data.user, sessionId: claims.session_id, passwordSignedInAt: passwordSignedInAtOf(claims) };
}

const subjectSchema = z.object({ sub: z.string() });

/** The access token of a request's `Authorization: Bearer` header, as requireRequestCaller reads it. */
export function bearerTokenOf(request: Request): string | null {
    return request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || null;
}

/**
 * The session behind a request's `Authorization: Bearer` access token, for a
 * route that has just had the auth server accept that token for `userId`
 * (requireRequestCaller, verifyAccessToken): the team and Prime routes are
 * called that way, not with the cookie. The browser's bearer token and its
 * cookie are the same session, so a proof from /api/auth/step-up holds for
 * both. Null when the header has no token, or one of another user or of no
 * session.
 */
export function bearerStepUpSession(request: Request, userId: string): StepUpSession | null {
    const token = bearerTokenOf(request);
    if (!token) return null;
    const subject = subjectSchema.safeParse(tokenPayload(token));
    if (!subject.success || subject.data.sub !== userId) return null;
    const claims = sessionClaims(token);
    if (!claims) return null;
    return { user: { id: userId }, sessionId: claims.session_id, passwordSignedInAt: passwordSignedInAtOf(claims) };
}

/** True when this session signed in with the password moments ago. */
export function signedInWithPasswordJustNow(session: StepUpSession, nowMs: number = Date.now()): boolean {
    return session.passwordSignedInAt !== null && nowMs - session.passwordSignedInAt <= FRESH_PASSWORD_SIGN_IN_SECONDS * 1000;
}

interface Who {
    userId: string;
    sessionId: string;
}

function whoOf(session: StepUpSession): Who {
    return { userId: session.user.id, sessionId: session.sessionId };
}

function hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

const idRows = z.array(z.object({ id: z.uuid() }));

/** Old rows go on the way in, as with passkey challenges. */
async function sweepExpired(service: ServiceClient): Promise<void> {
    const { error } = await service.from("auth_step_up_proofs").delete().lt("expires_at", new Date().toISOString());
    if (error) throw new Error(`step-up sweep failed: ${error.message}`);
}

/** Hands out a proof that the owner of this session just proved themselves with `method`. */
export async function issueStepUpProof(service: ServiceClient, session: StepUpSession, method: StepUpMethod): Promise<string> {
    await sweepExpired(service);
    const token = randomBytes(32).toString("base64url");
    const { error } = await service.from("auth_step_up_proofs").insert({
        user_id: session.user.id,
        session_id: session.sessionId,
        method,
        token_hash: hashToken(token),
        expires_at: new Date(Date.now() + STEP_UP_PROOF_SECONDS * 1000).toISOString(),
    });
    if (error) throw new Error(`step-up proof not saved: ${error.message}`);
    return token;
}

/** Whether `token` is a live, unspent proof of this user on this session. Spends nothing. */
export async function stepUpProofHolds(service: ServiceClient, session: StepUpSession, token: string): Promise<boolean> {
    const who = whoOf(session);
    const { data, error } = await service
        .from("auth_step_up_proofs")
        .select("id")
        .eq("token_hash", hashToken(token))
        .eq("user_id", who.userId)
        .eq("session_id", who.sessionId)
        .is("used_at", null)
        .gt("expires_at", new Date().toISOString());
    if (error) throw new Error(`step-up proof read failed: ${error.message}`);
    return idRows.parse(data).length === 1;
}

/**
 * Spends a proof: its id once, for this user on this session, before it runs
 * out; null otherwise. One statement, so two requests cannot both spend it.
 */
export async function spendStepUpProof(service: ServiceClient, session: StepUpSession, token: string): Promise<string | null> {
    const who = whoOf(session);
    const { data, error } = await service
        .from("auth_step_up_proofs")
        .update({ used_at: new Date().toISOString() })
        .eq("token_hash", hashToken(token))
        .eq("user_id", who.userId)
        .eq("session_id", who.sessionId)
        .is("used_at", null)
        .gt("expires_at", new Date().toISOString())
        .select("id");
    if (error) throw new Error(`step-up proof not spent: ${error.message}`);
    return idRows.parse(data)[0]?.id ?? null;
}

/** What let a session through spendFreshProof: the proof it spent, or none for a fresh password sign-in. */
export interface FreshProof {
    proofId: string | null;
}

/**
 * For a change a stolen session must not make (make someone a store admin,
 * open the saved Prime password): this session signed in with the password
 * moments ago, or `token` is a live step-up proof of it, spent here. Null
 * when neither holds: answer STEP_UP_REQUIRED. A change that then fails
 * gives the proof back (releaseStepUpProof), so the owner need not prove
 * themselves again for the next try.
 */
export async function spendFreshProof(service: ServiceClient, session: StepUpSession, token: string | undefined): Promise<FreshProof | null> {
    if (signedInWithPasswordJustNow(session)) return { proofId: null };
    if (token === undefined) return null;
    const spent = await spendStepUpProof(service, session, token);
    return spent ? { proofId: spent } : null;
}

/**
 * Runs `change` with `proof` spent. When it does not go through (an answer
 * that is not ok, or a throw) the proof is given back for the next try.
 */
export async function withSpentProof<T extends { ok: boolean }>(service: ServiceClient, proof: FreshProof, change: () => Promise<T>): Promise<T> {
    let answer: T | null = null;
    try {
        answer = await change();
        return answer;
    } finally {
        if (proof.proofId && !answer?.ok) await releaseStepUpProof(service, proof.proofId);
    }
}

/** Gives a spent proof back when the change it was spent on did not happen (a refused password). */
export async function releaseStepUpProof(service: ServiceClient, id: string): Promise<void> {
    const { error } = await service.from("auth_step_up_proofs").update({ used_at: null }).eq("id", id);
    if (error) reportOrderError(new Error(`step-up proof not released: ${error.message}`), { operation: "step-up-release" });
}

/** Records that a password-reset or invite link was just opened on this session. */
export async function recordEmailLinkGrant(service: ServiceClient, who: Who, kind: EmailLinkKind): Promise<void> {
    await sweepExpired(service);
    const { error } = await service.from("auth_step_up_proofs").insert({
        user_id: who.userId,
        session_id: who.sessionId,
        method: kind,
        expires_at: new Date(Date.now() + EMAIL_LINK_GRANT_SECONDS * 1000).toISOString(),
    });
    if (error) throw new Error(`email link grant not saved: ${error.message}`);
}

const grantRows = z.array(z.object({ id: z.uuid(), method: z.enum(["recovery", "invite"]) }));

/** Spends this session's email-link grant, if it has a live one. */
export async function spendEmailLinkGrant(
    service: ServiceClient,
    session: SignedInSession,
): Promise<{ id: string; kind: EmailLinkKind } | null> {
    const who = whoOf(session);
    const { data, error } = await service
        .from("auth_step_up_proofs")
        .update({ used_at: new Date().toISOString() })
        .eq("user_id", who.userId)
        .eq("session_id", who.sessionId)
        .in("method", ["recovery", "invite"])
        .is("used_at", null)
        .gt("expires_at", new Date().toISOString())
        .select("id, method");
    if (error) throw new Error(`email link grant not spent: ${error.message}`);
    const grant = grantRows.parse(data)[0];
    return grant ? { id: grant.id, kind: grant.method } : null;
}

/** What this account can prove itself with: its password, a passkey, or a link to its email. */
export interface StepUpMethods {
    password: boolean;
    passkey: boolean;
    email: string | null;
}

export async function stepUpMethods(service: ServiceClient, user: User): Promise<StepUpMethods> {
    const [hasPassword, passkeys] = await Promise.all([
        service.rpc("auth_user_has_password", { p_user_id: user.id }),
        service.from("user_passkeys").select("id", { count: "exact", head: true }).eq("user_id", user.id),
    ]);
    if (hasPassword.error) throw new Error(`password lookup failed: ${hasPassword.error.message}`);
    if (passkeys.error) throw new Error(`passkey count failed: ${passkeys.error.message}`);
    return {
        password: z.boolean().parse(hasPassword.data),
        passkey: (passkeys.count ?? 0) > 0,
        email: user.email ?? null,
    };
}

export type PasswordCheck = "ok" | "wrong" | "too_many";

/**
 * Asks the auth server whether `password` is this account's password, the
 * way a sign-in does, then ends the session that check opened (only that
 * one). A client of its own, never one that reads or writes data: a sign-in
 * on a data client would make its later queries run as the user. With the
 * service role, so Supabase's captcha does not apply: only the signed-in
 * owner reaches this, a few times (the route's limit).
 */
export async function checkAccountPassword(user: User, password: string): Promise<PasswordCheck> {
    if (!user.email) return "wrong";
    const probe = createSupabaseServiceClient();
    const { data, error } = await probe.auth.signInWithPassword({ email: user.email, password });
    if (error) {
        if (isAuthApiError(error) && error.status === 429) return "too_many";
        if (error.code === "invalid_credentials") return "wrong";
        throw new Error(`password check failed: ${error.message}`, { cause: error });
    }
    const { error: endError } = await probe.auth.signOut({ scope: "local" });
    if (endError) reportOrderError(new Error(`password check session not ended: ${endError.message}`), { operation: "step-up-password-signout" });
    return data.user.id === user.id ? "ok" : "wrong";
}
