"use client";

import { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { isAuthRetryableFetchError, type Session, type User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { activityLogger } from "@/lib/activity-logger";
import type { UserProfile, AuthContextType, SupportViewState } from "@/types/auth";
import { diag } from "@/lib/diag";
import { perfTrace } from "@/lib/perf-trace";
import { clearPersistedBooks } from "@/lib/orders/persisted-book";
import { CREATE_ORDER_DRAFT_PREFIX } from "@/lib/orders/create-order-draft";
import { reportOrderError } from "@/lib/order-telemetry";
import { startGoogleLink } from "@/lib/link-google-client";
import { sentryIdentityFor } from "@/lib/sentry-identity";
import { setReportIdentity } from "@/lib/report-error";
import type { UserRole } from "@/lib/permissions";
import { revokeDevicePush } from "@/lib/chat/revoke-device-push";
import { unlinkAppDevice } from "@/lib/android-app-client";
import { readProfileRow, readTenantAccess } from "@/lib/session-context";
import { hydrateBootQueries, takeBoot, type TakenBoot } from "@/lib/boot/take";
import { getQueryClient } from "@/lib/query-client";
import { useHelperStore } from "@/store/use-helper-store";
import { KNOWN_ACCESS_PREFIX, forgetAccess, recallAccess, rememberAccess, type KnownAccess } from "@/lib/auth/known-access";
import { ORDER_EDIT_DRAFT_PREFIX } from "@/lib/orders/order-edit-draft";
import { OUTBOX_PREFIX } from "@/lib/outbox";
import { KEPT_RECORDS_PREFIX } from "@/lib/goals/records-kept";
import { readStoredUser } from "@/lib/auth/stored-session";
import { connectionState, subscribeConnection } from "@/lib/connection";

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** Browser-storage keys that hold the signed-in user's store data. */
const DEVICE_KEY_PREFIXES = [
    "returns:",
    "chat-drafts",
    CREATE_ORDER_DRAFT_PREFIX,
    KNOWN_ACCESS_PREFIX,
    OUTBOX_PREFIX,
    ORDER_EDIT_DRAFT_PREFIX,
    KEPT_RECORDS_PREFIX,
];
/** Name prefix of the service worker's per-page cache (public/sw.js). */
const PAGE_CACHE_PREFIX = "schenider-dynamic-";

/**
 * Delete what the app keeps on the device for the signed-in user: the saved
 * order books, the returns cockpit's scanned orders and the unfinished New
 * order hold customer names, phones and addresses; chat drafts hold message text.
 */
function forgetDeviceData(): void {
    // The query cache holds the last user's shop data (money, orders,
    // settings) keyed by shop, not by person: on a shared tablet the next
    // person to sign in in the same tab would see it until each query
    // refetched.
    getQueryClient().clear();
    useHelperStore.getState().forget();
    clearPersistedBooks().catch((err: unknown) => reportOrderError(err, { operation: "orders-book-clear" }));
    try {
        for (const key of Object.keys(window.localStorage)) {
            if (DEVICE_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) window.localStorage.removeItem(key);
        }
    } catch (err) {
        reportOrderError(err, { operation: "device-storage-clear" });
    }
    // The service worker keeps the last server-rendered page of each route for
    // offline use (public/sw.js DYNAMIC_CACHE). Those pages belong to the user
    // who signed out, so they go too; the app shell cache stays.
    if (typeof caches !== "undefined") {
        caches
            .keys()
            .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PAGE_CACHE_PREFIX)).map((k) => caches.delete(k))))
            .catch((err: unknown) => reportOrderError(err, { operation: "page-cache-clear" }));
    }
}

/**
 * Sign out, first revoking this device's push alerts while the token still
 * works. A failed revoke is reported and never blocks the sign-out.
 */
async function signOutDevice(): Promise<void> {
    try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
            // Each revoke stands alone: a failed web-push revoke must not keep
            // the Android app ringing for someone who signed out of it.
            await revokeDevicePush(session.access_token).catch((err: unknown) =>
                reportOrderError(err, { operation: "push-revoke-on-signout" }));
            await unlinkAppDevice(session.access_token).catch((err: unknown) =>
                reportOrderError(err, { operation: "android-app-unlink-on-signout" }));
        }
    } catch (err) {
        reportOrderError(err, { operation: "push-revoke-on-signout" });
    } finally {
        await supabase.auth.signOut();
    }
}

/** Whether this sign-in is a support look-only viewer (the token's app_metadata says, set only by the staff console). */
async function isSupportViewerSession(): Promise<boolean> {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.user.app_metadata?.support_viewer === true;
}

/** How long an unanswered sign-in read may hold the page before what the device remembers is shown. */
const SLOW_READ_MS = 4_000;
/** The waits between asking again who the user is while the server does not answer; the last one repeats. */
const ASK_AGAIN_MS = [3_000, 6_000, 12_000, 24_000, 30_000];
/** The longest of those waits while the person looks at the connection screen instead of their page. */
const BLOCKED_ASK_AGAIN_MS = 8_000;

/** What this device remembers of `userId`'s access. Blocked storage is reported and remembers nothing. */
function knownAccessOf(userId: string): KnownAccess | null {
    try {
        return recallAccess(userId, window.localStorage, Date.now());
    } catch (err) {
        reportOrderError(err, { operation: "known-access-read" });
        return null;
    }
}

/** Keep `access` for the next open without an answer; null forgets what was kept. */
function keepAccess(userId: string, access: Omit<KnownAccess, "at"> | null): void {
    try {
        if (access) rememberAccess(userId, access, window.localStorage, Date.now());
        else forgetAccess(userId, window.localStorage);
    } catch (err) {
        reportOrderError(err, { operation: "known-access-write" });
    }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [session, setSession] = useState<Session | null>(null);
    const [role, setRole] = useState<UserRole | null>(null);
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [permissions, setPermissions] = useState<string[]>([]);
    const [tenantId, setTenantId] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [profileLoaded, setProfileLoaded] = useState(false);
    const [clientReady, setClientReady] = useState(false);
    // True once we've confirmed the signed-in user has NO user_profiles row —
    // e.g. a brand-new Google sign-in that hasn't been invited/provisioned.
    const [profileMissing, setProfileMissing] = useState(false);
    const [supportView, setSupportView] = useState<SupportViewState | null>(null);
    // The server could not be asked who this is. Cleared by the first answer.
    const [connectionLost, setConnectionLost] = useState(false);
    const [askCount, setAskCount] = useState(0);

    const currentUserIdRef = useRef<string | null>(null);
    const profileLoadedRef = useRef(false);
    // The tenant last published, readable inside fetchProfile's closure.
    const tenantIdRef = useRef<string | null>(null);
    // The live session last accepted; null while the app runs on the stored sign-in.
    const sessionRef = useRef<Session | null>(null);
    // supabase-js finished its own first look at the session. Until then it
    // holds the session lock, and asking would only break its renewal.
    const authReadyRef = useRef(false);
    // The role and permissions in state came from this device, not the server.
    const accessFromDeviceRef = useRef(false);

    // Keep ref in sync with state (ref is readable inside useEffect closures)
    const markProfileLoaded = useCallback((loaded: boolean) => {
        profileLoadedRef.current = loaded;
        setProfileLoaded(loaded);
    }, []);

    /** Show who the device remembers this user is (in `tenantId`, when that much is known). False when it remembers nothing. */
    const showKnownAccess = useCallback((userId: string, onlyTenantId?: string | null): boolean => {
        const known = knownAccessOf(userId);
        if (!known || (onlyTenantId !== undefined && known.tenantId !== onlyTenantId)) return false;
        accessFromDeviceRef.current = true;
        tenantIdRef.current = known.tenantId;
        setTenantId(known.tenantId);
        setRole(known.role);
        setProfile(known.profile);
        setPermissions(known.permissions);
        setProfileMissing(false);
        markProfileLoaded(true);
        return true;
    }, [markProfileLoaded]);

    // ── Fetch profile, role, and permissions ──
    // Resolves to the user's current tenant id (null when there is none or the
    // profile could not be loaded). `boot` is this page load's answer from the
    // server (lib/boot): only the first session of a load passes it.
    const fetchProfile = useCallback(async (userId: string, boot: Promise<TakenBoot | null> | null = null): Promise<string | null> => {
        // Undefined until the profile row says which shop is open.
        let currentTenantId: string | null | undefined;
        const slowTimer = setTimeout(() => {
            if (!profileLoadedRef.current && currentUserIdRef.current === userId) showKnownAccess(userId, currentTenantId);
        }, SLOW_READ_MS);
        try {
            // The server read who this user is, and the page's first figures,
            // while the page's code was still downloading. Taken only when it
            // is about this same user; else the reads below run as before.
            const booted = boot ? await boot : null;
            const seeded = booted?.payload.session?.userId === userId ? booted.payload.session : null;
            if (booted && seeded) hydrateBootQueries(getQueryClient(), booted);

            // Only an answered "no row" means no account. A read that failed
            // says nothing about the user, so it is asked again.
            const profileData = seeded ? seeded.profile : await readProfileRow(supabase, userId).then((read) => {
                if (read.kind === "failed") throw new Error(`Profile read failed: ${read.message}`);
                return read.kind === "row" ? read.profile : null;
            });

            if (!profileData) {
                diag.error(`[Auth] NO PROFILE for userId=${userId} — unprovisioned (invite-only)`);
                setRole(null);
                setProfile(null);
                setPermissions([]);
                setProfileMissing(true);
                markProfileLoaded(true);
                accessFromDeviceRef.current = false;
                keepAccess(userId, null);
                setConnectionLost(false);
                return null;
            }

            currentTenantId = profileData.current_tenant_id ?? null;
            perfTrace.mark('auth:profile-row', { boot: !!seeded });
            // The tenant is known from this row alone, so publish it now: the
            // order book and every other tenant-scoped read start while the
            // role and permissions below are still loading, instead of two
            // round trips later (measured 0.5-4.2s on /orders). This grants
            // nothing. RLS decides what those reads return, and every UI gate
            // fails closed on a null role (hasPermission, canAccessRoute,
            // RoleGuard), while PageGuard holds restricted routes until
            // profileLoaded.
            if (tenantIdRef.current !== currentTenantId) {
                // A different tenant than the role and permissions in state
                // were read for (a tenant switch): drop them in the same
                // render, so the new tenant is never paired with the old
                // tenant's role, and hold restricted routes on their skeleton
                // until this tenant's role is in.
                setRole(null);
                setPermissions([]);
                markProfileLoaded(false);
            }
            tenantIdRef.current = currentTenantId;
            setTenantId(currentTenantId);
            perfTrace.mark('auth:tenant', { hasTenant: !!currentTenantId });

            // The server read the role, permissions and support look with the
            // same function (lib/session-context.ts) for this tenant.
            const access = seeded && seeded.tenantId === currentTenantId
                ? seeded
                : await readTenantAccess(supabase, {
                    userId,
                    tenantId: currentTenantId,
                    platformRole: profileData.role,
                    isSupportViewer: isSupportViewerSession,
                });
            perfTrace.mark('auth:membership');

            setSupportView(access.supportView);
            setProfileMissing(false);
            setRole(access.role);
            setProfile(profileData);
            setPermissions(access.permissions);
            markProfileLoaded(true);
            accessFromDeviceRef.current = false;
            keepAccess(userId, currentTenantId && access.role && !access.supportView
                ? { profile: profileData, tenantId: currentTenantId, role: access.role, permissions: access.permissions }
                : null);
            setConnectionLost(false);
            setAskCount(0);
            perfTrace.mark('auth:profile-loaded', { role: access.role ?? 'none', perms: access.permissions.length });
            diag.log(`[Auth] PROFILE_OK userId=${userId} role=${access.role ?? 'none'} perms=${access.permissions.length} boot=${!!seeded}`);
            return currentTenantId;
        } catch (err) {
            diag.error(`[Auth] PROFILE_ERR userId=${userId}:`, err);
            // What is already on screen stays; else what the device remembers;
            // else the connection screen (PageGuard). Never "no account" or
            // "no permission": the server said neither. Asked again below.
            if (!profileLoadedRef.current) showKnownAccess(userId, currentTenantId);
            setConnectionLost(true);
            return null;
        } finally {
            clearTimeout(slowTimer);
        }
    }, [markProfileLoaded, showKnownAccess]);

    const refreshProfile = useCallback(async () => {
        if (user) await fetchProfile(user.id);
    }, [user, fetchProfile]);

    // ── Session health check on visibility change ──
    useEffect(() => {
        if (!session) return;

        const checkSession = async () => {
            const { data: { session: current }, error } = await supabase.auth.getSession();
            if (error || !current) {
                diag.error("[Auth] Session expired — attempting refresh");
                const { error: refreshErr } = await supabase.auth.refreshSession();
                // No answer is not a refusal: the sign-in is kept and tried again.
                if (refreshErr && !isAuthRetryableFetchError(refreshErr)) {
                    diag.error("[Auth] Refresh FAILED — signing out");
                    await signOutDevice();
                }
            }
        };

        const interval = setInterval(checkSession, 5 * 60 * 1000);
        const handleVisibility = () => {
            if (document.visibilityState === "visible") checkSession();
        };
        document.addEventListener("visibilitychange", handleVisibility);

        return () => {
            clearInterval(interval);
            document.removeEventListener("visibilitychange", handleVisibility);
        };
    }, [session]);

    /** Nobody is signed in on this device: drop everything held for the last user. */
    const clearSignIn = useCallback(() => {
        forgetDeviceData();
        sessionRef.current = null;
        currentUserIdRef.current = null;
        tenantIdRef.current = null;
        accessFromDeviceRef.current = false;
        setUser(null);
        setSession(null);
        setRole(null);
        setProfile(null);
        setSupportView(null);
        setPermissions([]);
        setTenantId(null);
        markProfileLoaded(false);
        setConnectionLost(false);
        setClientReady(false);
        setIsLoading(false);
    }, [markProfileLoaded]);

    /** A live session, from an auth event or from asking again: publish it and read who the user is. */
    const acceptSession = useCallback((current: Session, event: string) => {
        const isSameUser = current.user.id === currentUserIdRef.current;
        // Another account signed in over this one (a QR or passkey sign-in
        // without signing out first): nothing cached for the last account may
        // show to this one.
        if (!isSameUser && currentUserIdRef.current !== null) {
            getQueryClient().clear();
            useHelperStore.getState().forget();
        }

        sessionRef.current = current;
        currentUserIdRef.current = current.user.id;
        setUser(current.user);
        setSession(current);
        setClientReady(true);
        perfTrace.mark('auth:session', { event });
        setIsLoading(false);

        // Private Realtime channels (chat presence + per-conversation
        // broadcast) authorize via RLS on realtime.messages, which evaluates
        // auth.uid()/role from the JWT on the socket. The SSR cookie client
        // does NOT push that token to Realtime automatically, so set it
        // explicitly on every (re)auth: without it, private channels fall
        // back to `anon` and every subscribe is denied (presence shows 0).
        void supabase.realtime.setAuth(current.access_token);

        // Skip the redundant profile refetch when only the token rotated.
        if (event === 'TOKEN_REFRESHED' && isSameUser && profileLoadedRef.current && !accessFromDeviceRef.current) {
            diag.log(`[Auth] TOKEN_REFRESHED — same user, skipping profile fetch`);
            return;
        }

        // Fetch profile in background. The page load's first session may use
        // the server's answer read during load (lib/boot); a later sign-in or
        // refresh always reads.
        const profileTenant = fetchProfile(current.user.id, event === 'INITIAL_SESSION' ? takeBoot() : null);

        // Activity logging on sign-in. A support look-only sign-in writes
        // nothing (the database refuses it), so it logs nothing.
        if (event === 'SIGNED_IN' && current.user.app_metadata?.support_viewer !== true) {
            supabase.from('user_profiles').update({
                last_login_at: new Date().toISOString()
            }).eq('id', current.user.id).then();

            // The log row needs the tenant, which is only known once the profile is in.
            void profileTenant.then((tenant) =>
                activityLogger.log({
                    action: "user.login",
                    entityType: "user",
                    entityId: current.user.id,
                }, tenant),
            );
        }
    }, [fetchProfile]);

    /**
     * Still signed in here, but the expired token could not be renewed: run on
     * what the device remembers and keep asking. False when this device holds
     * no sign-in at all.
     */
    const runOnStoredSignIn = useCallback((): boolean => {
        const stored = readStoredUser(document.cookie);
        if (!stored) return false;
        diag.warn(`[Auth] NO ANSWER on renewal, running on the stored sign-in userId=${stored.id}`);
        currentUserIdRef.current = stored.id;
        setUser(stored);
        if (!profileLoadedRef.current) showKnownAccess(stored.id);
        setConnectionLost(true);
        setIsLoading(false);
        return true;
    }, [showKnownAccess]);

    // ── Ask again while the server does not answer ──
    useEffect(() => {
        if (!connectionLost) return;
        let asked = false;
        const ask = async () => {
            if (asked) return;
            asked = true;
            if (sessionRef.current) {
                await fetchProfile(sessionRef.current.user.id);
            } else if (authReadyRef.current) {
                const { data } = await supabase.auth.getSession();
                // A renewed token has already come through the auth event. One
                // another tab renewed is only found here.
                if (data.session && !sessionRef.current) acceptSession(data.session, 'ASKED_AGAIN');
                else if (!data.session && !readStoredUser(document.cookie)) clearSignIn();
            }
        };
        const askThenWait = () => ask()
            .catch((err: unknown) => diag.warn("[Auth] ASK_AGAIN failed, trying later:", err))
            .finally(() => setAskCount((count) => count + 1));
        const wait = ASK_AGAIN_MS[Math.min(askCount, ASK_AGAIN_MS.length - 1)];
        const timer = setTimeout(() => void askThenWait(), profileLoaded ? wait : Math.min(wait, BLOCKED_ASK_AGAIN_MS));
        const unsubscribe = subscribeConnection(() => {
            if (connectionState() === "online") void askThenWait();
        });
        return () => {
            clearTimeout(timer);
            unsubscribe();
        };
    }, [connectionLost, askCount, profileLoaded, fetchProfile, acceptSession, clearSignIn]);

    // ── Initialize auth state ──
    useEffect(() => {
        let mounted = true;
        const _tInit = performance.now();
        perfTrace.mark('auth:init');
        diag.log(`[Auth] INIT`);

        // Session lives in cookies (createBrowserClient): onAuthStateChange
        // fires INITIAL_SESSION with the cookie session on init, renewing an
        // expired token first. On a bad line that renewal is tried for up to
        // half a minute, so after a short wait the stored sign-in opens the app.
        const slowTimer = setTimeout(() => {
            if (mounted) runOnStoredSignIn();
        }, SLOW_READ_MS);
        // Safety net: if no auth event arrives within 15s, release the loading
        // state so the UI can't get stuck.
        const safetyTimeout = setTimeout(() => {
            if (mounted) {
                diag.error(`[Auth] SAFETY_TIMEOUT — 15s with no auth event, releasing loading state`);
                setIsLoading(false);
            }
        }, 15_000);
        const clearTimers = () => {
            clearTimeout(slowTimer);
            clearTimeout(safetyTimeout);
        };

        // ── Subscribe to auth events ──
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, currentSession) => {
            if (!mounted) return;
            authReadyRef.current = true;
            diag.log(`[Auth] EVENT=${event} hasSession=${!!currentSession} elapsed=${(performance.now() - _tInit).toFixed(1)}ms`);

            if (event === 'SIGNED_OUT') {
                clearTimers();
                void supabase.realtime.setAuth(); // drop the JWT from the socket
                clearSignIn();
            } else if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
                clearTimers();
                if (currentSession?.user) acceptSession(currentSession, event);
                // "No session" also when the renewal got no answer: then the
                // sign-in is still in the cookie, and nothing is dropped.
                else if (!runOnStoredSignIn()) clearSignIn();
            }
        });

        return () => {
            mounted = false;
            clearTimers();
            subscription.unsubscribe();
        };
    }, [acceptSession, clearSignIn, runOnStoredSignIn]);

    // ── Auth actions ──
    const signIn = useCallback(async (email: string, password: string, captchaToken?: string) => {
        setIsLoading(true);
        try {
            const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } });
            return { error };
        } finally {
            setIsLoading(false);
        }
    }, []);

    const signOut = useCallback(async () => {
        setIsLoading(true);
        try {
            await signOutDevice();
        } finally {
            setIsLoading(false);
        }
    }, []);

    const resetPassword = useCallback(async (email: string, captchaToken?: string) => {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: `${window.location.origin}/reset-password`,
            captchaToken,
        });
        return { error };
    }, []);

    const signInWithGoogle = useCallback(async (returnTo: string = '/orders', { pickAccount = false }: { pickAccount?: boolean } = {}) => {
        // PKCE OAuth → Google → back to /api/auth/callback, which exchanges the
        // code for a COOKIE session (createServerClient) and forwards to `next`.
        // Reuses the exact cookie callback the email/password flow already uses.
        const { error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: {
                redirectTo: `${window.location.origin}/api/auth/callback?next=${encodeURIComponent(returnTo)}`,
                ...(pickAccount && { queryParams: { prompt: 'select_account' } }),
            },
        });
        return { error };
    }, []);

    // Link a Google identity to the CURRENT logged-in account — same auth user
    // id, so ALL existing data is preserved; Google just becomes an additional
    // way to sign in. Only once this session proved it is the owner: a stolen
    // session must not add a way back in (lib/link-google-client.ts).
    const linkGoogle = useCallback((stepUpToken?: string) => startGoogleLink(stepUpToken), []);

    const retryAuth = useCallback(async () => {
        diag.log('[Auth] MANUAL_RETRY');
        setIsLoading(true);
        try {
            const { data: { session: current }, error } = await supabase.auth.getSession();
            if (error) {
                setIsLoading(false);
                return { error };
            }
            if (current?.user) {
                sessionRef.current = current;
                currentUserIdRef.current = current.user.id;
                setUser(current.user);
                setSession(current);
                setClientReady(true);
                await fetchProfile(current.user.id);
            }
            setIsLoading(false);
            return { error: null };
        } catch (err) {
            setIsLoading(false);
            return { error: err };
        }
    }, [fetchProfile]);

    // Attach identity to Sentry once, here, so every captured error is
    // attributable to a user and a tenant instead of being an anonymous stack
    // trace. Cleared on sign-out so a shared machine does not mis-attribute the
    // next session. The SDK is imported dynamically, as in
    // instrumentation-client.ts: this provider is in the root layout, and a
    // static import would put the SDK on every route's first load.
    const sentryUserId = user?.id ?? null;
    useEffect(() => {
        setReportIdentity(sentryIdentityFor(sentryUserId, tenantId, role));
    }, [sentryUserId, tenantId, role]);

    // Whether the current user already has a Google identity linked.
    const googleLinked = !!user?.identities?.some((i) => i.provider === 'google');

    return (
        <AuthContext.Provider
            value={{
                user,
                session,
                role,
                profile,
                permissions,
                tenantId,
                isLoading,
                profileLoaded,
                profileMissing,
                connectionLost,
                clientReady,
                signIn,
                signOut,
                resetPassword,
                signInWithGoogle,
                linkGoogle,
                googleLinked,
                refreshProfile,
                retryAuth,
                supportView,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error("useAuth must be used within an AuthProvider");
    }
    return context;
}

/**
 * Auth if there is any, `undefined` if this tree has no provider.
 *
 * For leaf components that only need a session to ENRICH themselves — a
 * picker that lists products, say. Throwing there turns a missing provider
 * into a blank screen for the whole form, when the honest behaviour is to
 * render with no data to offer. Anything that gates access or writes must
 * keep using `useAuth`, so a missing provider stays loud.
 */
export function useOptionalAuth() {
    return useContext(AuthContext);
}
