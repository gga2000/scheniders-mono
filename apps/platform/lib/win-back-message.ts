/**
 * The message a quiet customer gets on the win-back page («رجّع زباينك»). It
 * goes from the shop's own WhatsApp to a customer, so it is Arabic in both app
 * languages. Three rules hold for every shop: it names only a product the shop
 * can sell now, it promises no discount or deadline, and it always ends with
 * the way to stop.
 */

/** What the shop's own wording may contain; each is filled in per customer. */
export const WIN_BACK_PLACEHOLDERS = ["{الاسم}", "{المنتج}", "{المدة}", "{المتجر}"] as const;

/** Added under every message, the shop's own wording included. */
export const WIN_BACK_STOP_LINE = "إذا ما تعجبك رسائلنا، اكتب «وقف» وما ندز بعد.";

const RUNS_OUT = "هلا {الاسم}، وياك {المتجر}. آخر مرة أخذت {المنتج} قبل {المدة}، وإذا قرب يخلص فهو متوفر عندنا هسه. ندزلك واحد؟";
const KEEPS = "هلا {الاسم}، وياك {المتجر}. آخر مرة أخذت {المنتج} قبل {المدة}، وإن شاء الله عجبك. إذا ردت شي ثاني إحنا موجودين.";
const NO_PRODUCT = "هلا {الاسم}، وياك {المتجر}. صار {المدة} من آخر طلب إلك، وإن شاء الله كلشي عجبك. إذا ردت شي إحنا موجودين.";

/** Kinds of goods that are used up, so "it may be running out" is true. */
const USED_UP: ReadonlySet<string> = new Set(["perfume", "beauty", "food"]);

/** Fermi's ready text for a shop that sells `businessTypes`. */
export function readyWinBackText(businessTypes: readonly string[]): string {
    return businessTypes.length > 0 && businessTypes.every((type) => USED_UP.has(type)) ? RUNS_OUT : KEEPS;
}

/** Whole months since a purchase, 30 days each. */
export function monthsSince(iso: string, now: Date = new Date()): number {
    return Math.max(1, Math.floor((now.getTime() - new Date(iso).getTime()) / (30 * 86_400_000)));
}

/** «شهرين», «4 أشهر», «سنة»: how a person says it. The number stays on the line of its word (\u00a0). */
export function arabicMonths(months: number): string {
    if (months >= 12) {
        const years = Math.floor(months / 12);
        if (years === 1) return "سنة";
        return years === 2 ? "سنتين" : `${years}\u00a0سنوات`;
    }
    if (months === 11) return "11\u00a0شهر";
    if (months === 1) return "شهر";
    return months === 2 ? "شهرين" : `${months}\u00a0أشهر`;
}

/** Name parts that mean nothing alone: «أبو علي», «عبد الله», «ام حسين». */
const JOINED = /^(ابو|أبو|ام|أم|عبد|بنت|ابن)$/;

/** The name to greet by, or "" when what was typed is not a name. */
export function greetingName(fullName: string | null): string {
    const parts = (fullName ?? "").trim().split(/\s+/);
    const name = JOINED.test(parts[0]) && parts[1] ? `${parts[0]} ${parts[1]}` : parts[0];
    return name.length > 1 && !/\d|@/.test(name) ? name : "";
}

export interface WinBackCustomer {
    name: string | null;
    boughtAt: string;
    /** What they took last, only while the shop can sell it. */
    productName: string | null;
}

/** The whole message for one customer. `wording` is the shop's own text; without one, Fermi's. */
export function winBackMessage(
    { name, boughtAt, productName }: WinBackCustomer,
    shop: { name: string; businessTypes: readonly string[]; wording: string | null },
    now: Date = new Date(),
): string {
    const chosen = shop.wording ?? readyWinBackText(shop.businessTypes);
    // A text about the product cannot be sent to somebody whose product is gone.
    const text = !productName && chosen.includes("{المنتج}") ? NO_PRODUCT : chosen;
    const values: Record<string, string> = {
        "{الاسم}": greetingName(name),
        "{المتجر}": shop.name.trim(),
        "{المنتج}": productName ?? "",
        "{المدة}": arabicMonths(monthsSince(boughtAt, now)),
    };
    const filled = text
        .replace(/\{(?:الاسم|المتجر|المنتج|المدة)\}/g, (key) => values[key])
        // No name to greet by: «هلا ،» becomes «هلا،».
        .replace(/[ \t]+([،.؟!])/g, "$1")
        .replace(/[ \t]{2,}/g, " ")
        .trim();
    return `${filled}\n\n${WIN_BACK_STOP_LINE}`;
}
