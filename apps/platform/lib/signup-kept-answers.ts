import { firstValue, readSignupHandover, type SearchParams, type SignupHandover } from "@/lib/signup-handover";
import { SIGNUP_PAGE } from "@/lib/signup-paths";
import { SHOP_NAME_MAX } from "@scheniders/shared";

/**
 * The sign-up form's answers, kept over the way to Google and back. In a
 * cookie that only the sign-up page gets, so that the server's HTML already
 * opens on the question they left with everything in it, in whichever tab
 * Google brings them back to.
 */
export const KEPT_ANSWERS_COOKIE = "fermi_signup";

/** Long enough to find a forgotten Google password, short enough for a borrowed phone. */
const KEEP_SECONDS = 30 * 60;

export function keepAnswers({ name, phone, slug, sells, city }: SignupHandover): void {
    const answers = new URLSearchParams({ name: name.slice(0, SHOP_NAME_MAX), phone, slug: slug ?? "", sells: sells.join(","), city });
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${KEPT_ANSWERS_COOKIE}=${encodeURIComponent(answers.toString())}; Path=${SIGNUP_PAGE}; Max-Age=${KEEP_SECONDS}; SameSite=Lax${secure}`;
}

export function forgetAnswers(): void {
    document.cookie = `${KEPT_ANSWERS_COOKIE}=; Path=${SIGNUP_PAGE}; Max-Age=0; SameSite=Lax`;
}

/** What the form opens with: the answers in the link, else the ones kept (the cookie's value, decoded once). */
export function openingAnswers(params: SearchParams, kept: string | undefined): SignupHandover {
    const inLink = ["name", "phone", "slug", "sells"].some((key) => firstValue(params, key) !== null);
    if (inLink || kept === undefined) return readSignupHandover(params);
    return readSignupHandover(Object.fromEntries(new URLSearchParams(kept)));
}
