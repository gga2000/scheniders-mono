// The abaya look's shop speaks to a woman on every page. The app's Arabic is
// written to a man and said to her word by word (@scheniders/shared/to-her), so
// a part that prints a line without the voice would speak to a man again, and
// nothing would break to show it. Here the whole preview shop is drawn, and no
// line in it may have a word left to change.

import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CUSTOMER_ORDER_STAGES, resolveNarrative, type LocaleCode, type PageId, type RuntimeContext } from "@scheniders/shared";
import { lookShopSlug } from "@scheniders/shared/look-shop";
import { TO_HER, saidToHer } from "@scheniders/shared/to-her";
import { toSectionTenant } from "@scheniders/sections";
import { useCart } from "@scheniders/sections/helpers/cart-store";
import { VoiceProvider } from "@scheniders/sections/helpers/voice";
import { lookShopBySlug, sampleCartOf, type LookShop } from "@/lib/look-shops/look-shop";
import type { OrderPageOrder } from "@/lib/order-page-view";
import { NoOrder } from "./order-page/no-order";
import { OrderPage } from "./order-page/order-page";
import { CANCEL_LABEL, PROBLEM_LABEL } from "./order-page/strings";
import { ReorderCard } from "./reorder/reorder-card";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("next/navigation", async (original) => ({ ...(await original<object>()), useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/finding", () => ({
  findingFor: async () => ({ ads: [], seen: [], questions: [{ id: "q1", question: "شنو القماش؟", answer: "كريب." }] }),
}));

const { V2Page } = await import("./v2-page");

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Lets the parts that wait for the browser, and the saved cart, arrive. */
const settle = () => new Promise<void>((done) => setTimeout(done, 50));

let root: Root | undefined;

async function shopOf(lookId: string): Promise<LookShop> {
  const shop = await lookShopBySlug(lookShopSlug(lookId));
  if (!shop) throw new Error(`no preview shop for ${lookId}`);
  return shop;
}

/** Not the shop's words: code, and Fermi's own line at the foot of every store,
 *  which speaks to whoever wants a store of their own. */
const NOT_THE_SHOP = "style,script,[data-powered-by-fermi]";

/** What the shopper reads or hears of a page: its words, and the ones that
 *  stand in fields and name buttons without any. */
function linesOf(page: HTMLElement): string[] {
  const words = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  const lines: string[] = [];
  while (words.nextNode()) {
    const { parentElement, data } = words.currentNode as Text;
    if (!parentElement?.closest(NOT_THE_SHOP)) lines.push(data);
  }
  for (const name of ["placeholder", "aria-label", "title", "alt"]) {
    for (const el of page.querySelectorAll(`[${name}]`)) lines.push(el.getAttribute(name) ?? "");
  }
  return lines.map((line) => line.trim()).filter((line) => /[ء-ي]/.test(line));
}

async function draw(lookId: string, pageId: PageId, locale: LocaleCode = "ar"): Promise<HTMLElement> {
  const { tenant, products, categories, productIdsByCategory } = await shopOf(lookId);
  const v2 = tenant.store_config_v2;
  const page = v2?.pages.find((p) => p.page_id === pageId);
  if (!v2 || !page) throw new Error(`${lookId} has no page ${pageId}`);
  const runtime: RuntimeContext = { page_id: pageId, breakpoint: "mobile", locale, audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-24T09:00:00Z") };
  const drawn = await V2Page({
    v2,
    page,
    runtime,
    renderCtx: { tenant, products, categories, category_product_ids: productIdsByCategory, ...(pageId === "product" ? { product: products[0] } : {}) },
  });
  return drawPart(drawn);
}

async function drawPart(part: ReactNode): Promise<HTMLElement> {
  const place = document.body.appendChild(document.createElement("div"));
  root = createRoot(place);
  await act(async () => {
    root?.render(part);
    await settle();
  });
  return place;
}

beforeEach(async () => {
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", vi.fn(async (_: string, init?: RequestInit) =>
    init?.method === "POST" ? Response.json({ error: "server" }, { status: 500 }) : Response.json({ products: [], places: [], left: 0, samePhone: false }),
  ));
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("ResizeObserver", Observer);
  // What the test browser has no answer for.
  HTMLImageElement.prototype.decode = async () => {};
  Element.prototype.animate = () => new EventTarget() as Animation;
  Element.prototype.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  await useCart.persist.rehydrate();
});

afterEach(async () => {
  await act(async () => root?.unmount());
  document.body.replaceChildren();
  useCart.setState({ items: [] });
  vi.unstubAllGlobals();
});

const fillCart = async (lookId: string) => useCart.setState({ items: sampleCartOf((await shopOf(lookId)).products) });

/** What she picks to tell the shop («مو اللي طلبته») is said by her, not to her. */
const HER_WORDS = new Set([CANCEL_LABEL, PROBLEM_LABEL].flatMap((labels) => Object.values(labels).map((label) => label.ar)));

/** The lines that still speak to a man. */
const toAMan = (page: HTMLElement) => linesOf(page).filter((line) => !HER_WORDS.has(line) && saidToHer(line) !== line);

describe("the abaya shop", () => {
  const PAGES: PageId[] = ["home", "category", "product", "search", "cart", "checkout", "checkout_success", "track", "about", "faq", "contact", "policy_shipping", "policy_returns", "policy_privacy", "policy_terms"];

  it.each(PAGES)("speaks to a woman on its %s page", async (pageId) => {
    if (pageId === "checkout" || pageId === "cart") await fillCart("t1_rail");
    const page = await draw("t1_rail", pageId);
    expect(linesOf(page).length).toBeGreaterThan(10);
    expect(toAMan(page)).toEqual([]);
  });

  it("speaks to her in an empty cart", async () => {
    expect(toAMan(await draw("t1_rail", "cart"))).toEqual([]);
  });

  it("tells her what is missing in the order form", async () => {
    await fillCart("t1_rail");
    const page = await draw("t1_rail", "checkout");
    const before = linesOf(page).length;
    const form = page.querySelector("form");
    if (!form) throw new Error("the checkout has no form");
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await settle();
    });
    expect(linesOf(page).length).toBeGreaterThan(before);
    expect(toAMan(page)).toEqual([]);
  });

  it("leaves other languages as they are", async () => {
    await fillCart("t1_rail");
    const page = await draw("t1_rail", "cart", "ku");
    expect(linesOf(page).join(" ")).not.toContain("چي");
  });
});

describe("the pages of her own", () => {
  const herOrder = async (stage: OrderPageOrder["stage"]) => {
    const { tenant, products } = await shopOf("t1_rail");
    const order: OrderPageOrder = {
      id: "o1", number: "4261225018", level: "full", stage, placed_at: "2026-12-24T09:00:00Z", customer_name: "سارة", phone: "07712345678",
      address: { governorate: "BG", city: "الكرادة", details: "قرب الساحة" }, is_gift: false, is_replacement: false, paid: false,
      lines: products.slice(0, 2).map((p, index) => ({ index, product_id: p.id, variant_id: null, name: p.name, variant_name: "M", image_url: null, price: p.price, quantity: 1, can_swap: true })),
      money: { delivery_fee: 5000, discount: 0, adjustment: 0, total: 105_000, collect: 105_000, pay: 0 },
      self_confirmed_at: null,
      can: { confirm: stage === "placed", edit: stage === "placed", pieces: true, phone: true, cancel: stage === "placed" ? "now" : null, not_home: stage === "shipped", exchange: stage === "delivered", problem: stage === "delivered" },
      requests: [{ kind: "problem", status: "open", reply: null, created_at: "2026-12-24T10:00:00Z" }],
    };
    const shop = { call: "07701928374", whatsapp: "07701928374", confirmationSent: false, doorCash: "collect" } as const;
    const narratives = Object.fromEntries(CUSTOMER_ORDER_STAGES.map((one) => [one, resolveNarrative(one, "ar", null, shop, saidToHer)])) as Record<OrderPageOrder["stage"], ReturnType<typeof resolveNarrative>>;
    return (
      <VoiceProvider voice={TO_HER}>
        <OrderPage
          tenantId={tenant.id}
          locale="ar"
          initial={{ door: { open_before_paying: true, exchange_days: 3 }, exchange_fee: 5000, orders: [order] }}
          narratives={narratives}
          whatsapp="9647701928374"
          road={null}
        />
      </VoiceProvider>
    );
  };

  it.each(CUSTOMER_ORDER_STAGES)("says her order to her when it is %s, and every sheet it opens", async (stage) => {
    const page = await drawPart(await herOrder(stage));
    expect(linesOf(page).length).toBeGreaterThan(8);
    expect(toAMan(page)).toEqual([]);
    // Each opens a sheet over the page; the page itself stays as it is.
    const names = [...page.querySelectorAll("button")].map((button) => button.textContent ?? "");
    for (const name of names) {
      const button = [...page.querySelectorAll("button")].find((one) => one.textContent === name);
      await act(async () => {
        button?.click();
        await settle();
      });
      expect(toAMan(document.body), name).toEqual([]);
    }
  });

  it("says that no order is known here", async () => {
    const page = await drawPart(<VoiceProvider voice={TO_HER}><NoOrder locale="ar" /></VoiceProvider>);
    expect(linesOf(page).length).toBeGreaterThan(1);
    expect(toAMan(page)).toEqual([]);
  });

  it("offers her the last order again", async () => {
    const { tenant, products } = await shopOf("t1_rail");
    const lines = products.slice(0, 2).map((p) => ({ product_id: p.id, variant_id: null, quantity: 1, title: p.name, variant: null, image: null, unit: null, unit_step: null, most: 9, base: p.price, tiers: [], wrap: 0 }));
    const customer = { customer_name: "سارة كاظم", phone: "07712345678", governorate_code: "BG", address_details: "الكرادة" };
    const page = await drawPart(
      <VoiceProvider voice={TO_HER}>
        <ReorderCard tenant={toSectionTenant(tenant, { name: tenant.business_name, logo_url: undefined })} last={{ lines, customer }} governorate={null} whatsapp="9647701928374" locale="ar" className="" />
      </VoiceProvider>,
    );
    expect(toAMan(page)).toEqual([]);
    // The sheet comes with the tap: loaded here first, it is slow under the tests.
    await import("./reorder/reorder-sheet");
    await act(async () => {
      page.querySelector("button")?.click();
      await settle();
    });
    const sheet = page.querySelector("dialog");
    if (!sheet) throw new Error("the sheet did not open");
    expect(linesOf(sheet).length).toBeGreaterThan(5);
    expect(toAMan(page)).toEqual([]);
  });
});

it("every other look says the same lines as they are written", async () => {
  await fillCart("t1_outfit");
  expect(toAMan(await draw("t1_outfit", "checkout")).length).toBeGreaterThan(3);
});
