import { describe, expect, it } from "vitest";
import { pendingPurchaseKey } from "@scheniders/shared";
import { isPlausiblePixelId, metaAdvancedMatchingJs } from "./analytics-pixels";

const HASH = "a".repeat(64);

const TENANT = "b5c4f2d4-834f-4af4-822d-9b9826a8f45a";

/** `stored` sits under `storedKey`; every other key reads empty. */
function runInit(js: string, stored: string | null, storedKey?: string): Record<string, string> {
  const sessionStorage = { getItem: (k: string) => (storedKey === undefined || k === storedKey ? stored : null) };
  return new Function("sessionStorage", `${js};return am;`)(sessionStorage) as Record<string, string>;
}

describe("metaAdvancedMatchingJs", () => {
  it("sends the country and the visitor id on every page", () => {
    expect(runInit(metaAdvancedMatchingJs(HASH), null)).toEqual({ country: "iq", external_id: HASH });
  });

  it("drops a visitor id that is not a SHA-256 hash", () => {
    expect(runInit(metaAdvancedMatchingJs("x'];alert(1)//"), null)).toEqual({ country: "iq" });
    expect(runInit(metaAdvancedMatchingJs(null), null)).toEqual({ country: "iq" });
  });

  it("uses the buyer's phone and phone id after an order", () => {
    const b = "b".repeat(64);
    const c = "c".repeat(64);
    const stored = JSON.stringify({ ph: b, external_id: c, ts: Date.now() });
    expect(runInit(metaAdvancedMatchingJs(HASH, TENANT), stored, pendingPurchaseKey(TENANT))).toEqual({ country: "iq", external_id: c, ph: b });
  });

  it("ignores another store's handoff and a stale one", () => {
    const stored = JSON.stringify({ ph: "b".repeat(64), external_id: "c".repeat(64), ts: Date.now() });
    expect(runInit(metaAdvancedMatchingJs(HASH, TENANT), stored, pendingPurchaseKey("other-store"))).toEqual({ country: "iq", external_id: HASH });
    const old = JSON.stringify({ ph: "b".repeat(64), ts: Date.now() - 2 * 60 * 60 * 1000 });
    expect(runInit(metaAdvancedMatchingJs(HASH, TENANT), old, pendingPurchaseKey(TENANT))).toEqual({ country: "iq", external_id: HASH });
  });
});

describe("isPlausiblePixelId", () => {
  it("takes a real Snap pixel id", () => {
    expect(isPlausiblePixelId("snap", "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d")).toBe(true);
  });

  // The id is written into an inline <script>: only a closed character set
  // may pass, whatever the length.
  it.each([
    "abc');alert(document.cookie);//",
    "1a2b3c4d-5e6f</script><script>alert(1)</script>",
    "1a2b3c4d 5e6f 4a7b 8c9d",
    "1a2b3c4d\\5e6f-4a7b-8c9d",
    'abcdefgh"ijklmnop',
  ])("refuses a Snap id with characters outside [A-Za-z0-9-]: %s", (id) => {
    expect(isPlausiblePixelId("snap", id)).toBe(false);
  });

  it.each([
    ["meta", "123456789012345", "1234567890');x('"],
    ["tiktok", "C4ABCDEFGH1234567890", "C4ABCDEFGH12');x('"],
    ["ga", "G-ABC123XYZ", "G-ABC123');x('"],
    ["gtm", "GTM-ABC123", "GTM-ABC12');x('"],
  ] as const)("keeps %s ids to their own closed format", (provider, good, bad) => {
    expect(isPlausiblePixelId(provider, good)).toBe(true);
    expect(isPlausiblePixelId(provider, bad)).toBe(false);
  });
});
