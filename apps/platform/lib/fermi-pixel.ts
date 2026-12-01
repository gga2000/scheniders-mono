import { pixelPhoneDigits } from "@scheniders/shared";

/**
 * Fermi's own Meta Pixel (dataset "Fermi - usefermi.com"), the same one the
 * usefermi.com landing and /features pages load. Only the sign-up page sends
 * to it: merchants' dashboards are never tracked.
 *
 * The app never loads Meta's pixel script (lib/fermi-pixel.test.ts holds it to that). The
 * sign-up page is where the password is typed, and the app's session lives in
 * cookies a script on the page can read, so any outside script there could
 * take both, and with client navigation it stayed loaded into the signed-in
 * app (audit A-04, 29 Nov 2026). The page sends Meta's script-free image
 * pixel instead: one request to facebook.com/tr per event that runs no code
 * here. What the owner typed for matching is SHA-256 hashed in the page
 * before it leaves, as Meta asks of the image pixel.
 *
 * What this gives up against the script: Meta's Conversions API gateway only
 * copies events the script sends, so these three events have no server-side
 * copy; and the script's automatic matching and its own `_fbp` cookie on this
 * page are gone. The `_fbp` the landing page set (a usefermi.com cookie) is
 * still sent, so Meta still joins the landing visit to the sign-up.
 */
export const FERMI_META_PIXEL_ID = "3224251964631306";

/** sessionStorage key prefix: the landing hand-over Lead was sent for this number in this tab. */
export const LANDING_LEAD_SENT_KEY = "fermi:landing-lead:";

const PIXEL_ENDPOINT = "https://www.facebook.com/tr";

/** What the owner typed, plain; hashed before it is sent. */
export interface PixelUserData {
    em?: string;
    ph?: string;
    country?: string;
}

export interface PixelEvent {
    event: "PageView" | "Lead" | "CompleteRegistration";
    custom?: Record<string, string>;
    user?: PixelUserData;
}

/** Where the event happens: the page address and the cookies Meta's ids live in. */
export interface PixelPage {
    href: string;
    cookie: string;
}

async function sha256Hex(text: string): Promise<string> {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function cookieValue(cookie: string, name: string): string | null {
    for (const part of cookie.split(";")) {
        const [key, ...rest] = part.trim().split("=");
        if (key === name && rest.length > 0) return decodeURIComponent(rest.join("="));
    }
    return null;
}

/**
 * The image pixel's address for one event. The page address goes without its
 * query: the landing hand-over puts the owner's number and name there.
 */
export async function pixelEventUrl({ event, custom = {}, user = {} }: PixelEvent, page: PixelPage, nowMs: number = Date.now()): Promise<string> {
    const at = new URL(page.href);
    const params = new URLSearchParams({ id: FERMI_META_PIXEL_ID, ev: event, dl: `${at.origin}${at.pathname}`, ts: String(nowMs), noscript: "1" });
    for (const [key, value] of Object.entries(custom)) params.set(`cd[${key}]`, value);
    for (const [key, value] of Object.entries(user)) {
        if (value) params.set(`ud[${key}]`, await sha256Hex(value));
    }
    const fbp = cookieValue(page.cookie, "_fbp");
    if (fbp) params.set("fbp", fbp);
    // An ad click carries fbclid; Meta's script would keep it as _fbc.
    const fbclid = at.searchParams.get("fbclid");
    const fbc = cookieValue(page.cookie, "_fbc") ?? (fbclid ? `fb.1.${nowMs}.${fbclid}` : null);
    if (fbc) params.set("fbc", fbc);
    return `${PIXEL_ENDPOINT}?${params.toString()}`;
}

/** Sends one event as an image request: no script, and only the site, never the page address, as the referrer. */
export async function sendPixelEvent(event: PixelEvent): Promise<void> {
    const url = await pixelEventUrl(event, { href: window.location.href, cookie: document.cookie });
    const image = new Image(1, 1);
    image.referrerPolicy = "origin";
    image.src = url;
}

/**
 * The sign-up page was opened: its PageView, and the landing hand-over Lead.
 * The landing page's sign-up sheet sends the owner here with their WhatsApp
 * number in `?phone=`; that hand-over is the Lead. It is sent from this page,
 * not the landing page, because a request fired as the landing page navigates
 * away can be cancelled. Once per number per tab, so a reload does not count
 * it twice.
 */
export async function trackSignupVisit(): Promise<void> {
    await sendPixelEvent({ event: "PageView" });
    const query = new URLSearchParams(window.location.search);
    const phone = (query.get("phone") ?? "").replace(/\D/g, "");
    if (!/^07\d{9}$/.test(phone)) return;
    const key = `${LANDING_LEAD_SENT_KEY}${phone}`;
    try {
        if (window.sessionStorage.getItem(key)) return;
        window.sessionStorage.setItem(key, "1");
    } catch {
        // Storage is blocked: still send the Lead.
    }
    await sendPixelEvent({
        event: "Lead",
        custom: { content_name: "fermi_trial", content_category: query.get("type") ?? "" },
        user: { ph: `964${phone.slice(1)}`, country: "iq" },
    });
}

/**
 * A new merchant account was created. Sends Meta's standard
 * CompleteRegistration with the owner's email and phone, hashed, for
 * matching. The account starts on the free trial, so the event names it.
 */
export async function trackSignupComplete(owner: { email: string; phone?: string | null; sells: readonly string[] }): Promise<void> {
    const user: PixelUserData = { em: owner.email.trim().toLowerCase(), country: "iq" };
    const ph = pixelPhoneDigits(owner.phone);
    if (ph) user.ph = ph;
    await sendPixelEvent({
        event: "CompleteRegistration",
        custom: { content_name: "fermi_trial", content_category: owner.sells.join(","), status: "true" },
        user,
    });
}
