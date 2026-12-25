import { reportError } from "@/lib/report-error";
import { HAS_ALL_TEXTS, pageTexts } from "@/lib/page-texts";

/*
 * The net under the sorted texts (lib/page-texts/sort.ts). A key this page did
 * not bring makes it fetch the whole Arabic dictionary, once, and draw again.
 * Every key that was needed for is reported: the build should have sent it.
 */

const missing = new Set<string>();
const listeners = new Set<() => void>();
let asked = HAS_ALL_TEXTS;
/** Counts up when texts were added, so what is on screen is drawn again. */
let version = 0;

async function loadAll(): Promise<void> {
    const { ar } = await import("@/lib/i18n-ar");
    const unsent = [...missing].filter((key) => key in ar && !(key in pageTexts));
    Object.assign(pageTexts, ar);
    version++;
    for (const listener of listeners) listener();
    if (unsent.length > 0) reportError(new Error(`Texts the build did not send with the page: ${unsent.join(", ")}`));
}

/** Called while drawing, for a key that has no text here. */
export function textMissing(key: string): void {
    if (typeof window === "undefined" || version > 0 || HAS_ALL_TEXTS) return;
    missing.add(key);
    if (asked) return;
    asked = true;
    loadAll().catch((err: unknown) => {
        asked = false;
        reportError(err);
    });
}

export const textsVersion = (): number => version;

export function onTextsAdded(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
