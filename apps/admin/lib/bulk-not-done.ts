import type { ConsoleLang } from "./console-lang";
import { wordList } from "./word-list";

/** A shop a bulk action did not do, as /api/bulk answers it. `name` is null when it could not be read. */
export type BulkFailure = { tenant_id: string; name?: string | null; error: string };

/** The most shops one bulk action takes (/api/bulk). */
export const BULK_MAX_SHOPS = 100;

/** Why a bulk action over these shops is refused before anything runs, or null. */
export function tooManyShops(count: number, lang: ConsoleLang = "en"): string | null {
  if (count <= BULK_MAX_SHOPS) return null;
  const ticked = count.toLocaleString("en-US");
  return lang === "ar"
    ? `اختار ${BULK_MAX_SHOPS} متجر بالأكثر (${ticked} محدد).`
    : `Pick at most ${BULK_MAX_SHOPS} shops (${ticked} ticked).`;
}

/** Names in an Arabic sentence: "أ"، "أ و ب"، "أ، ب و ج". */
function wordListAr(names: readonly string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join("، ")} و${names[names.length - 1]}`;
}

export function isBulkFailureList(value: unknown): value is BulkFailure[] {
  return (
    Array.isArray(value) &&
    value.every((f) => {
      if (typeof f !== "object" || f === null) return false;
      const { tenant_id, error, name } = f as Record<string, unknown>;
      return typeof tenant_id === "string" && typeof error === "string" && (name == null || typeof name === "string");
    })
  );
}

/**
 * One line per reason, naming the shops it held back, so staff know which
 * shops to look at: "Not done for Kut Shop and Najaf Gifts: <reason>". Past
 * three names the rest are counted; with no names it says how many.
 */
export function notDoneLines(failed: readonly BulkFailure[], lang: ConsoleLang = "en"): string[] {
  const byReason = new Map<string, BulkFailure[]>();
  for (const f of failed) byReason.set(f.error, [...(byReason.get(f.error) ?? []), f]);
  return [...byReason].map(([reason, shops]) => {
    const names = shops.flatMap((s) => (s.name ? [s.name] : [])).slice(0, 3);
    const rest = shops.length - names.length;
    if (lang === "ar") {
      if (names.length === 0) return `${shops.length} ما انعملت: ${reason}`;
      return `ما انعملت لـ ${wordListAr(rest > 0 ? [...names, `${rest} غيرهم`] : names)}: ${reason}`;
    }
    if (names.length === 0) return `${shops.length} not done: ${reason}`;
    return `Not done for ${wordList(rest > 0 ? [...names, `${rest} more`] : names)}: ${reason}`;
  });
}
