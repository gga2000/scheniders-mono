/** A day like "10 Nov 2026", in the app's language with Latin digits. */
export function formatBillingDate(iso: string, language: string): string {
    return new Date(iso).toLocaleDateString(language === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

/** Whether `iso` is already past. */
export function hasPassed(iso: string, now: number = Date.now()): boolean {
    return new Date(iso).getTime() <= now;
}
