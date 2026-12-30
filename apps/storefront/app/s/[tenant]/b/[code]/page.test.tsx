import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { LocaleCode } from "@scheniders/shared";
import { TO_HER, saidToHer } from "@scheniders/shared/to-her";
import { speaker, type Voice } from "@scheniders/shared/voice";
import type { Tenant } from "@/lib/types";
import { A, B, CODE, TENANT, basket, line, linkRow, product } from "@/lib/testing/basket-rows";
import { createFakeSupabase, type Row } from "@/lib/testing/fake-supabase";

const shop = {
  id: TENANT,
  slug: "shop",
  business_name: "شنايدر",
  status: "active",
  store_config: { contact: { whatsapp_number: "07801234567" } },
  store_config_v2: null,
} as unknown as Tenant;

const db = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: () => db.client }));
vi.mock("@/lib/queries", () => ({ listCategories: async () => [], getProductImages: async () => [], listProducts: async () => [] }));
vi.mock("@/lib/route-guards", () => ({ requireStoreTenant: async () => shop, resolveStoreTenant: async () => shop }));
vi.mock("@/components/baskets/basket-opened", () => ({ BasketOpened: () => "[opened]" }));
vi.mock("@/lib/seo", async (original) => ({ ...(await original<object>()), getStorefrontBase: async () => ({ origin: "https://shop.example", storeBase: "", baseUrl: "https://shop.example" }) }));
const grants = vi.fn<() => { orderId: string }[]>();
vi.mock("@/lib/order-page", () => ({ orderPageGrants: async () => grants() }));
vi.mock("next/navigation", async (original) => ({ ...(await original<object>()), useRouter: () => ({ refresh: vi.fn() }) }));
let locale: LocaleCode;
/** How the shop's look says the app's own lines. */
let voice: Voice | undefined;
vi.mock("@/components/store-frame", async () => {
  const { VoiceProvider } = await import("@scheniders/sections/helpers/voice");
  return {
    StoreFrame: ({ children }: { children: (locale: LocaleCode, voice: (line: string) => string) => ReactNode }) =>
      voice ? <VoiceProvider voice={voice}>{children(locale, speaker(voice))}</VoiceProvider> : children(locale, speaker(voice)),
  };
});

import BasketLinkPage, { generateMetadata } from "./page";

const params = Promise.resolve({ tenant: "shop", code: CODE });
/** The page of a basket: its row, and the shop's shelves today. */
async function page(over: Row = {}, products: Row[] = [product(A), product(B, { display_name: "خير فيوجن", price: 36_750 })], query: Record<string, string> = {}, credit = 0) {
  db.client = createFakeSupabase({ basket_links: [linkRow(over)], products, product_variants: [] }, { rpc: { customer_credit_left: () => ({ data: credit, error: null }) } }).client;
  const html = renderToStaticMarkup(await BasketLinkPage({ params, searchParams: Promise.resolve(query) }));
  return { html, text: html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ") };
}
const chatText = (html: string) => new URL(html.match(/href="(https:\/\/wa\.me[^"]+)"/)![1].replaceAll("&amp;", "&")).searchParams.get("text");

beforeEach(() => {
  locale = "ar";
  voice = undefined;
  grants.mockReturnValue([]);
});

describe("the basket page", () => {
  it("shows what is in the basket and asks only for what is missing", async () => {
    const { text } = await page({ basket: basket([line(A), line(B, { quantity: 2 })], { customer_name: "زينب علي", phone: "07712345678" }) });
    expect(text).toContain("سلتك جاهزة بس اكتب عنوانك واطلبها. انفوي بلو 31,000 خير فيوجن ×2 73,500 التوصيل 5,000 تدفع عند الباب 109,500 د.ع");
  });

  it("never tells whoever opens it the customer's name, number or address", async () => {
    const { html, text } = await page({ basket: basket([line(A)], { customer_name: "زينب علي", phone: "07712345678", governorate_code: "BGD", address_details: "الكرادة قرب ساحة الحرية" }) });
    expect(text).toContain("كلشي جاهز، بس اضغط واطلبها.");
    expect(text).toContain("07•• ••• ••78");
    for (const secret of ["زينب", "7712345678", "الكرادة", linkRow().id]) expect(html).not.toContain(secret);
  });

  it("says what sold out, what is left, what is a gift and what came off", async () => {
    const sent = basket([line(A, { quantity: 3 }), line(B), line(B, { price: 0, follows_price: false, tracks_stock: false })]);
    const { text } = await page({ basket: { ...sent, discount: 2000, delivery_fee: 0 } }, [product(A, { stock_quantity: 2 }), product(B, { display_name: "خير فيوجن", stock_quantity: 0 })]);
    expect(text).toContain("انفوي بلو ×2 بقى منها 2 بس 62,000 خير فيوجن خلصت، شلناها من السلة خير فيوجن مجاني الخصم − 2,000 التوصيل مجاني تدفع عند الباب 60,000 د.ع");
  });

  it("names the customer's credit apart from the discount, as much of it as waits now", async () => {
    const sent = { ...basket([line(A)], { phone: "07712345678" }), discount: 1000, credit: 5000 };
    expect((await page({ basket: sent }, undefined, undefined, 3000)).text).toContain("الخصم − 1,000 رصيدك من المتجر − 3,000 التوصيل 5,000 تدفع عند الباب 32,000 د.ع");
    expect((await page({ basket: sent })).text).not.toContain("رصيدك");
  });

  it("asks nobody for money twice", async () => {
    const { text } = await page({ basket: basket([line(A)], { payment_status: "prepaid" }) });
    expect(text).toContain("المجموع مدفوع 36,000 د.ع");
    expect(text).not.toContain("تدفع عند الباب");
  });

  it("sends a late customer to the shop's chat with their link", async () => {
    const { html, text } = await page({ expires_at: new Date(Date.now() - 1000).toISOString() });
    expect(text).toContain("خلص وقت هاي السلة السلال تبقى 3 أيام");
    expect(chatText(html)).toBe(`هلا، خلص وقت سلتي. تكدرون تجددوها؟\nhttps://shop.example/b/${CODE}`);
  });

  it("offers another choice when all of it sold out", async () => {
    const { html, text } = await page({}, [product(A, { stock_quantity: 0 })]);
    expect(text).toContain("خلصت القطع اللي بسلتك");
    expect(chatText(html)).toContain("شنو البديل؟");
  });

  it("takes who ordered it to their order, and tells anyone else only that it was ordered", async () => {
    const ordered = { ordered_at: new Date().toISOString(), order_id: "o1" };
    grants.mockReturnValue([{ orderId: "o1" }]);
    const mine = await page(ordered);
    expect(mine.text).toContain("طلبت هاي السلة");
    expect(mine.html).toContain('href="/my-order"');
    grants.mockReturnValue([{ orderId: "another" }]);
    const other = await page(ordered);
    expect(other.text).toContain("هاي السلة انطلبت");
    expect(other.html).not.toContain("my-order");
    // An order deleted since matches nobody's.
    grants.mockReturnValue([{ orderId: "another" }]);
    expect((await page({ ...ordered, order_id: null })).text).toContain("هاي السلة انطلبت");
  });

  it("speaks to a woman in a shop for women", async () => {
    const toAMan = ({ html }: { html: string }) => html.split(/<[^>]+>/).filter((line) => saidToHer(line) !== line);
    const past = { expires_at: new Date(Date.now() - 1000).toISOString() };
    const ordered = { ordered_at: new Date().toISOString(), order_id: "o1" };
    const views = async () => [await page(), await page({ basket: basket([line(A)], { customer_name: "زينب علي" }) }), await page(past), await page({}, [product(A, { stock_quantity: 0 })]), await page(ordered)];
    for (const view of await views()) expect(toAMan(view)).not.toEqual([]);
    voice = TO_HER;
    for (const view of await views()) expect(toAMan(view)).toEqual([]);
  });

  it("tells the team when the customer looks at it, never when they look themselves or after it was ordered", async () => {
    expect((await page()).text).toContain("[opened]");
    expect((await page({}, undefined, { sb_quiet: "1" })).text).not.toContain("[opened]");
    expect((await page({ ordered_at: new Date().toISOString() })).text).not.toContain("[opened]");
  });

  it("is a page of the shop like any other when the code is unknown", async () => {
    db.client = createFakeSupabase({ basket_links: [], products: [], product_variants: [] }).client;
    await expect(BasketLinkPage({ params, searchParams: Promise.resolve({}) })).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  });
});

describe("the card in the chat", () => {
  it("is the basket while it can be ordered, and the shop itself after", async () => {
    await page();
    const open = await generateMetadata({ params });
    expect(open).toMatchObject({
      robots: { index: false, follow: false },
      referrer: "no-referrer",
      openGraph: { title: "سلتك جاهزة: 36,000 د.ع", description: "انفوي بلو", url: `https://shop.example/b/${CODE}`, images: [{ type: "image/jpeg" }] },
    });
    expect(JSON.stringify(open)).toMatch(new RegExp(`https://shop\\.example/share-picture/basket/${CODE}/[a-z0-9]+`));
    await page({ ordered_at: new Date().toISOString() });
    const closed = await generateMetadata({ params });
    expect(closed.openGraph).toMatchObject({ title: "شنايدر" });
    expect(JSON.stringify(closed)).not.toContain("share-picture/basket");
    expect(closed.robots).toEqual({ index: false, follow: false });
  });
});
