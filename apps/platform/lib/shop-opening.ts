import { diag } from "@/lib/diag";
import { supabase } from "@/lib/supabase";

/** From the last sign-up button into the new shop (components/auth/enter-new-shop.tsx). */

/**
 * The sign-up answer brought the new owner's session as cookies. The app that
 * is already open in this tab takes it up here, the way a sign-in on this page
 * would. False when it could not: a page loaded afresh reads the cookies itself.
 */
export async function takeUpOwnerSession(): Promise<boolean> {
    try {
        const { data } = await supabase.auth.getSession();
        if (!data.session) return false;
        const { error } = await supabase.auth.setSession(data.session);
        if (error) throw error;
        return true;
    } catch (cause) {
        diag.warn("[Auth] New owner's session not taken up, loading the first page afresh:", cause);
        return false;
    }
}

const KEY = "fermi.signup.opening";
/** A tab left on the film for longer than this starts over. */
const KEEP_MS = 10 * 60_000;

/** The shop is opening in this tab: a refresh then goes on into it, not back to an empty form. */
export function keepShopOpening(): void {
    try {
        sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
        // Private windows may refuse storage: only a refresh in these few seconds is different.
    }
}

export function forgetShopOpening(): void {
    try {
        sessionStorage.removeItem(KEY);
    } catch {
        // Nothing could be kept there either.
    }
}

/** Whether this page was refreshed while the shop was opening. Answers yes once. */
export function takeShopOpening(): boolean {
    try {
        const at = Number(sessionStorage.getItem(KEY) ?? NaN);
        sessionStorage.removeItem(KEY);
        return Date.now() - at < KEEP_MS;
    } catch {
        return false;
    }
}
