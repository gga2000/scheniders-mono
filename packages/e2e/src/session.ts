import type { BrowserContext } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { ANON_KEY, BACKEND_URL, anonymous } from "./backend";

export interface Session {
    userId: string;
    accessToken: string;
    cookies: { name: string; value: string; domain: string; path: string; sameSite: "Lax" }[];
    /** The shop whose "first order ever" card and first stage this person has seen. Left out, they come up over the page, as they do for a new shop. */
    sawFirstOrderOf?: string;
}

/** Signs in with email and password and returns the cookies the apps' own sign-in writes. */
export async function signIn(email: string, password: string): Promise<Session> {
    const { data, error } = await anonymous().auth.signInWithPassword({ email, password });
    if (error) throw new Error(`Sign-in refused for ${email}: ${error.message}`);
    const written = new Map<string, string>();
    const ssr = createServerClient(BACKEND_URL, ANON_KEY, {
        cookies: { getAll: () => [], setAll: (list) => list.forEach((cookie) => written.set(cookie.name, cookie.value)) },
    });
    const kept = await ssr.auth.setSession(data.session);
    if (kept.error) throw new Error(`Session refused for ${email}: ${kept.error.message}`);
    return {
        userId: data.user.id,
        accessToken: data.session.access_token,
        cookies: [...written]
            .filter(([, value]) => value !== "")
            .map(([name, value]) => ({ name, value, domain: "localhost", path: "/", sameSite: "Lax" as const })),
    };
}

export async function openAs(context: BrowserContext, session: Session): Promise<void> {
    await context.addCookies(session.cookies);
    if (!session.sawFirstOrderOf) return;
    await context.addInitScript((key) => {
        // A label is drawn in a sandboxed frame, which has no storage and shows no cards.
        if (window.origin === "null") return;
        if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify({ first: true, stage: 1 }));
    }, `fermiWins:${session.sawFirstOrderOf}`);
}
