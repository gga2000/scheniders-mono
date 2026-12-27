import type { Page } from "@playwright/test";
import { BACKEND_URL, db, rows } from "./backend";

export interface GoogleAccount {
    email: string;
    userId: string;
}

/** Someone who has come in with Google once: an account at the sign-in server, with no password and no shop. */
export async function googleAccount(email: string): Promise<GoogleAccount> {
    const made = await db.auth.admin.createUser({ email, email_confirm: true });
    if (made.error) throw made.error;
    return { email, userId: made.data.user.id };
}

/**
 * Whoever presses a Google button on this page comes back as `account`. The
 * sign-in server would send the browser to Google and take it back with a code
 * for the app; here the browser is handed that code at once (e2e_google_code,
 * stack/up.sh). From the code on, all is real.
 */
export async function googleSaysItIs(page: Page, { userId }: GoogleAccount): Promise<void> {
    await page.route(
        (url) => url.href.startsWith(`${BACKEND_URL}/auth/v1/authorize`) && url.searchParams.get("provider") === "google",
        async (route) => {
            const asked = new URL(route.request().url()).searchParams;
            const back = new URL(asked.get("redirect_to") ?? "");
            back.searchParams.set("code", await rows(db.rpc("e2e_google_code", { p_user_id: userId, p_challenge: asked.get("code_challenge") })));
            await route.fulfill({ status: 302, headers: { location: back.href } });
        },
    );
}
