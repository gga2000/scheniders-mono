import { describe, expect, it } from "vitest";
import { pendingPurchaseKey } from "@scheniders/shared";
import { isPlausiblePixelId, metaAdvancedMatchingJs, metaPixelJs, tiktokPixelJs } from "./analytics-pixels";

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

// =====================================================================
// The pixel libraries download when the phone is idle, not before the
// order form is ready. The stubs they leave behind keep every event.
// =====================================================================

type Page = {
  win: Record<string, unknown>;
  document: object;
  scripts: string[];
  timers: number[];
  fireLoad: () => void;
  runIdle: () => void;
};

/** A page that records the <script> tags added to it and holds idle work. */
function pixelPage(opts: { readyState?: string; idleCallback?: boolean } = {}): Page {
  const scripts: string[] = [];
  const idle: Array<() => void> = [];
  const loadListeners: Array<() => void> = [];
  const document = {
    readyState: opts.readyState ?? "interactive",
    createElement: () => ({ src: "" }),
    getElementsByTagName: () => [
      { parentNode: { insertBefore: (el: { src: string }) => scripts.push(el.src) } },
    ],
  };
  const win: Record<string, unknown> = {
    addEventListener: (name: string, fn: () => void) => {
      if (name === "load") loadListeners.push(fn);
    },
  };
  if (opts.idleCallback !== false) win.requestIdleCallback = (fn: () => void) => idle.push(fn);
  return {
    win,
    document,
    scripts,
    timers: [],
    fireLoad: () => loadListeners.splice(0).forEach((fn) => fn()),
    runIdle: () => idle.splice(0).forEach((fn) => fn()),
  };
}

function run(js: string, page: Page) {
  const setTimeoutStub = (_fn: () => void, ms: number) => page.timers.push(ms);
  // `with` lets the snippet reach window globals (fbq, ttq) by bare name, as in a browser.
  new Function("window", "document", "setTimeout", `with(window){${js}}`)(page.win, page.document, setTimeoutStub);
}

describe("pixel scripts wait for an idle phone", () => {
  it("Meta: sets up fbq at once, downloads fbevents.js only at idle, keeps early events", () => {
    const page = pixelPage();
    run(metaPixelJs("123456789012345", HASH, TENANT), page);
    const fbq = page.win.fbq as ((...a: unknown[]) => void) & { queue: unknown[][] };
    expect(page.scripts).toEqual([]);
    fbq("track", "AddToCart", { value: 35000 });
    // init + PageView from the snippet, then the shopper's own event
    expect(fbq.queue.map((a) => a[0])).toEqual(["init", "track", "track"]);
    page.fireLoad();
    expect(page.scripts).toEqual([]);
    page.runIdle();
    expect(page.scripts).toEqual(["https://connect.facebook.net/en_US/fbevents.js"]);
  });

  it("Meta: a page that already finished loading still waits for idle", () => {
    const page = pixelPage({ readyState: "complete" });
    run(metaPixelJs("123456789012345"), page);
    expect(page.scripts).toEqual([]);
    page.runIdle();
    expect(page.scripts).toHaveLength(1);
  });

  it("Meta: without requestIdleCallback it falls back to a 2 s timer", () => {
    const page = pixelPage({ readyState: "complete", idleCallback: false });
    run(metaPixelJs("123456789012345"), page);
    expect(page.scripts).toEqual([]);
    expect(page.timers).toEqual([2000]);
  });

  it("TikTok: every pixel id loads its own events.js at idle, early events are queued", () => {
    const page = pixelPage();
    run(tiktokPixelJs(["C4ABCDEFGH1234567890", "C5ZZZZZZZZ1234567890"]), page);
    const ttq = page.win.ttq as unknown[][] & { track: (...a: unknown[]) => void };
    ttq.track("InitiateCheckout", { value: 35000 });
    expect(page.scripts).toEqual([]);
    expect(ttq.map((a) => a[0])).toEqual(["page", "track"]);
    page.fireLoad();
    page.runIdle();
    expect(page.scripts).toEqual([
      "https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=C4ABCDEFGH1234567890&lib=ttq",
      "https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=C5ZZZZZZZZ1234567890&lib=ttq",
    ]);
  });
});
