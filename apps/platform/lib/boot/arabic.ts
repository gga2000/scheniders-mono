import { ar } from "@/lib/i18n-ar";
import { interpolate, lookup } from "@/lib/translate";

/** A text of the first page in Arabic: only the Arabic page is drawn early (lib/boot/script.ts). */
export function text(key: string, vars?: Record<string, string | number>): string {
    return interpolate(lookup(ar, "ar", key, vars) ?? "", vars);
}
