import type { Dozens } from "./cart";

/** The list a shop is putting together, as its phone keeps it: closing the page loses nothing. */
export interface KeptCart {
  /** The id the list is sent with. A new one with every change, so the same list sent twice is written once. */
  id: string;
  dozens: Dozens;
}

/** Random even where the page is not served over https and `randomUUID` is missing. */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** What the phone kept, or null when there is nothing in it to use. */
export function readKept(raw: string | null): KeptCart | null {
  if (!raw) return null;
  let kept: unknown;
  try {
    kept = JSON.parse(raw);
  } catch {
    // Written by something else, or cut short: the same as nothing.
    return null;
  }
  if (!isObject(kept) || typeof kept.id !== "string" || !isObject(kept.dozens)) return null;
  const dozens = Object.fromEntries(Object.entries(kept.dozens).filter((e): e is [string, number] => Number.isInteger(e[1]) && Number(e[1]) > 0));
  return Object.keys(dozens).length ? { id: kept.id, dozens } : null;
}
