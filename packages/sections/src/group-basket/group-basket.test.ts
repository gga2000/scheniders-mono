// @vitest-environment jsdom
import type { CartItem } from "@scheniders/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GroupLine, GroupState } from "@scheniders/shared/group-basket";

const TENANT = "11111111-1111-4111-8111-111111111111";
const item = (product_id: string, quantity = 1, over: Partial<CartItem> = {}): CartItem => ({ product_id, variant_id: null, name: product_id, variant_name: null, price: 1000, quantity, image_url: null, ...over });

/** The store's side of one basket, and whether it can be reached. */
function store() {
  const asks: { action: string; items?: GroupLine[]; at?: number; keepalive: boolean }[] = [];
  const self = {
    asks,
    state: "open" as GroupState,
    version: 1,
    others: 2,
    mine: [] as GroupLine[],
    up: true,
    /** What the page of a phone in it is drawn with. */
    served: () => ({ state: self.state, group: self.group() }),
    group: (code = "a2b3c4d5e6") => ({ code, owner: "علي", names: ["علي", "نور"], pieces: self.others + self.mine.reduce((sum, line) => sum + line.quantity, 0), version: self.version }),
    parts: () => asks.filter((ask) => ask.action === "part").map((ask) => ask.items),
  };
  // Not a real Response: reading one takes the clock that these tests hold.
  const answer = (status: number, body?: unknown) => ({ status, ok: status < 300, json: async () => body });
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const ask = JSON.parse(String(init.body));
    asks.push({ ...ask, keepalive: init.keepalive === true });
    if (!self.up) throw new TypeError("offline");
    if (ask.action === "leave") return answer(204);
    if (self.state !== "open") return answer(409, { closed: self.state });
    if (ask.items) self.mine = ask.items;
    self.version++;
    return answer(200, { group: self.group(ask.code) });
  });
  return self;
}

/** A page of the store on this phone: the modules start new, the phone's storage stays. */
async function page() {
  stops.splice(0).forEach((stop) => stop());
  vi.resetModules();
  const [cart, group, sync, actions] = await Promise.all([import("../helpers/cart-store"), import("./store"), import("./sync"), import("./actions")]);
  cart.loadSavedCart();
  group.loadSavedGroup();
  stops.push(sync.watchCart());
  return {
    ...sync,
    ...actions,
    ...group,
    add: (added: CartItem) => cart.useCart.getState().addItem(added),
    cart: () => cart.useCart.getState().items.map((i) => [i.product_id, i.quantity]),
    kept: () => group.useGroupStore.getState(),
  };
}

const stops: (() => void)[] = [];
const see = (hidden: boolean) => {
  Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
  document.dispatchEvent(new Event("visibilitychange"));
};
/** Long enough for a change to be sent and answered. */
const settle = () => vi.advanceTimersByTimeAsync(1000);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-25T12:00:00Z") });
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  localStorage.clear();
  Object.defineProperty(document, "hidden", { configurable: true, value: false });
});
afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("this phone's part", () => {
  it("starts as its cart, and follows every change to it", async () => {
    const [shop, phone] = [store(), await page()];
    phone.add(item("a", 2));
    phone.add(item("box", 1, { line_key: "x:y", box_pieces: [{ product_id: "x", name: "" }, { product_id: "y", name: "" }] }));
    expect(await phone.startGroup(TENANT, "علي")).toMatchObject({ kind: "in" });
    const start = [{ product_id: "a", variant_id: null, quantity: 2 }, { product_id: "box", variant_id: null, quantity: 1, box_pieces: ["x", "y"] }];
    expect(shop.mine).toEqual(start);

    // Three quick taps are one change.
    for (let tap = 0; tap < 3; tap++) phone.add(item("b"));
    await settle();
    expect(shop.parts()).toEqual([[...start, { product_id: "b", variant_id: null, quantity: 3 }]]);
    // Nothing changed: nothing is sent, and nothing keeps looking.
    await settle();
    expect(shop.parts()).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("goes along at once when the shopper leaves the page, and is sent again until somebody answers", async () => {
    const [shop, phone] = [store(), await page()];
    phone.add(item("a"));
    await phone.startGroup(TENANT, "علي");
    phone.add(item("b"));
    see(true);
    expect(shop.asks.at(-1)).toMatchObject({ action: "part", keepalive: true });
    await settle();
    see(false);
    await settle();
    expect(shop.parts()).toHaveLength(1);

    shop.up = false;
    phone.add(item("c"));
    await settle();
    shop.up = true;
    expect(shop.mine).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(5000);
    expect(shop.mine).toHaveLength(3);
    // Each one is later than the last, or the store would keep the older cart.
    const at = shop.asks.flatMap((ask) => ask.at ?? []);
    expect(at).toEqual([...new Set(at)].sort((a, b) => a - b));
  });

  it("is what the cart was before this phone came in, once the basket is done", async () => {
    const [shop, phone] = [store(), await page()];
    phone.add(item("old", 2));
    await phone.joinGroup(TENANT, "a2b3c4d5e6", "نور");
    expect(phone.cart()).toEqual([]);
    phone.add(item("a", 2));
    await settle();
    // Added on another page of the store, after somebody ordered the basket.
    shop.state = "ordered";
    const next = await page();
    next.add(item("a"));
    next.add(item("late"));
    await settle();
    expect(next.cart()).toEqual([["a", 1], ["late", 1], ["old", 2]]);
    expect(next.kept()).toMatchObject({ record: null, over: { why: "ordered", group: { owner: "علي" } } });
  });
});

describe("the end of it", () => {
  it.each([
    ["ordered", [["old", 1]]],
    ["ended", [["a", 1], ["old", 1]]],
  ] as const)("is learnt from the page when the basket is %s", async (state, cart) => {
    const shop = store();
    const phone = await page();
    phone.add(item("old"));
    await phone.joinGroup(TENANT, "a2b3c4d5e6", "نور");
    phone.add(item("a"));
    await settle();
    shop.state = state;
    const next = await page();
    next.meetServed(shop.served(), TENANT);
    await settle();
    expect(next.cart()).toEqual(cart);
    // Its cookie goes too, and a page drawn before says nothing again.
    expect(shop.asks.at(-1)).toMatchObject({ action: "leave" });
    next.useGroupStore.setState({ over: null });
    next.meetServed(shop.served(), TENANT);
    expect(next.kept().over).toBeNull();
  });

  it("is the shopper's own: they go with their pieces, and may come back", async () => {
    const [shop, phone] = [store(), await page()];
    phone.add(item("old"));
    await phone.joinGroup(TENANT, "a2b3c4d5e6", "نور");
    phone.add(item("a"));
    expect(await phone.leaveGroup(TENANT, "a2b3c4d5e6")).toEqual({ kind: "left" });
    await settle();
    expect(phone.cart()).toEqual([["a", 1], ["old", 1]]);
    expect(shop.parts()).toEqual([]);
    phone.meetServed(shop.served(), TENANT);
    expect(phone.kept().record).toBeNull();

    await phone.joinGroup(TENANT, "a2b3c4d5e6", "نور");
    expect(phone.kept().record?.aside).toHaveLength(2);
  });
});

describe("a page and a phone that disagree", () => {
  it("asks once when the page knows of no basket, and takes the store's word", async () => {
    const [shop, phone] = [store(), await page()];
    phone.add(item("a"));
    await phone.startGroup(TENANT, "علي");
    // The page it went to was drawn before: it has just heard from the store.
    phone.meetServed(null, TENANT);
    await settle();
    expect(shop.parts()).toEqual([]);

    const next = await page();
    next.meetServed(null, TENANT);
    await settle();
    expect(shop.parts()).toHaveLength(1);
    expect(next.kept().record?.group.version).toBe(shop.version);
  });

  it("goes on in the basket of its cookie when the phone's storage was emptied", async () => {
    const shop = store();
    shop.mine = [{ product_id: "a", variant_id: null, quantity: 1 }];
    const phone = await page();
    phone.meetServed(shop.served(), TENANT);
    await settle();
    // Its pieces in the basket stay till it adds something.
    expect(shop.parts()).toEqual([]);
    expect(phone.kept().record?.group.pieces).toBe(3);
  });
});
