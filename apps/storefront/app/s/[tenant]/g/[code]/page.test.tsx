import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { LocaleCode } from "@scheniders/shared";
import { TO_HER, saidToHer } from "@scheniders/shared/to-her";
import { speaker, type Voice } from "@scheniders/shared/voice";
import type { Tenant } from "@/lib/types";
import { A, B, BASKET_ID, CODE, TENANT } from "@/lib/testing/basket-rows";
import { createFakeSupabase, type Row } from "@/lib/testing/fake-supabase";
import { groupRow, onShelf, phoneOf, piece } from "@/lib/testing/group-rows";

const shop = {
  id: TENANT,
  slug: "shop",
  business_name: "شنايدر",
  status: "active",
  plan: "team",
  store_config: { contact: { whatsapp_number: "07801234567" } },
  store_config_v2: { commerce: { shipping: { default_rate: { fee_iqd: 5000 } } } },
} as unknown as Tenant;

const M = vi.hoisted(() => ({ client: null as unknown, cookies: {} as Record<string, string>, grants: [] as { orderId: string }[] }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => (M.cookies[name] ? { value: M.cookies[name] } : undefined) }) }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: () => M.client }));
vi.mock("@/lib/queries", () => ({ listCategories: async () => [], getProductImages: async () => [], listProducts: async () => [] }));
vi.mock("@/lib/route-guards", () => ({ requireStoreTenant: async () => shop, resolveStoreTenant: async () => shop }));
vi.mock("@/lib/seo", async (original) => ({ ...(await original<object>()), getStorefrontBase: async () => ({ origin: "https://shop.example", storeBase: "", baseUrl: "https://shop.example" }) }));
vi.mock("@/lib/order-page", () => ({ orderPageGrants: async () => M.grants }));
vi.mock("@/lib/price-tests", async (original) => ({ ...(await original<object>()), runningPriceTestsFresh: async () => [], currentVisitorKey: async () => undefined }));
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

import GroupBasketPage, { generateMetadata } from "./page";

const [ALI, NOOR] = [["علي", piece(A, 2)], ["نور", piece(B)]] as const;
const [mine, hers] = ["انفوي بلو", "خير فيوجن"];
const PRODUCTS = [onShelf(A), onShelf(B, { display_name: hers, price: 20_000 })];
const params = Promise.resolve({ tenant: "shop", code: CODE });

/** What one phone sees: `person` is its place in the basket, null for one that only has the link. */
async function page(person: number | null, basket: Row = groupRow([ALI, NOOR]), products: Row[] = PRODUCTS, orders: Row[] = []) {
  M.cookies = person === null ? {} : { fm_group: phoneOf(person) };
  M.client = createFakeSupabase({ group_baskets: [basket], products, product_variants: [], product_tiered_pricing: [], orders }).client;
  const html = renderToStaticMarkup(await GroupBasketPage({ params }));
  return { html, text: html.replace(/<[^>]+>/g, " ").replace(/&nbsp;| /g, " ").replace(/\s+/g, " ") };
}
/** The words of the yellow button. */
const mainButton = (html: string) => html.match(/<(button|a)[^>]*bg-bk-primary.*?<\/\1>/)?.[0].replace(/<span aria-hidden.*?<\/span>|<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

beforeEach(() => {
  locale = "ar";
  voice = undefined;
  M.grants = [];
});

describe("a basket that is open", () => {
  it("shows whoever got the link whose it is and who took what, and asks only for a name", async () => {
    const { html, text } = await page(null);
    expect(text).toContain("سلة علي");
    expect(text).toContain("ضيف اللي تريده من موبايلك. توصيلة وحدة، وواحد يدفع عند الباب.");
    expect(text).toMatch(new RegExp(`علي .*60,000 د.ع .*${mine} ×2 .*نور .*20,000 د.ع .*${hers}`));
    expect(html.match(/<input/g)).toHaveLength(1);
    expect(mainButton(html)).toContain("ضيف اللي تريده");
    // What it all comes to is between those who are in it.
    expect(text).not.toMatch(/85,000|تدفع|دز الرابط|غيّر قطعك/);
  });

  it("asks the first one, still alone, to send the link", async () => {
    const { html, text } = await page(0, groupRow([ALI]));
    expect(text).toContain("دز الرابط، وكلمن يضيف اللي يريده من موبايله.");
    expect(mainButton(html)).toContain("دز الرابط لأهلك وربعك");
    expect(new URL(html.match(/href="(https:\/\/wa\.me[^"]+)"/)![1]).searchParams.get("text")).toBe(`سويت سلة وحدة إلنا كلنا، ضيفوا اللي تريدونه:\nhttps://shop.example/g/${CODE}`);
    expect(text).toContain("ما تنتظر أحد؟ اطلبها هسه");
    expect(text).toContain("تدفع عند الباب 65,000 د.ع");
  });

  it("gives the one whose basket it is one button for all of it", async () => {
    const { html, text } = await page(0);
    expect(text).toContain("شخصين، توصيلة وحدة");
    expect(text).toContain("علي (إنت)");
    expect(text).toContain("التوصيل، مرة وحدة للكل 5,000 تدفع عند الباب 85,000 د.ع");
    expect(mainButton(html)).toContain("اطلبها كلها سوا");
    expect(html.match(/غيّر قطعك/g)).toHaveLength(1);
    expect(text).toContain("دز الرابط لواحد ثاني");
  });

  it("leads the others back to the store, and lets any of them be the one who pays", async () => {
    const { html, text } = await page(1);
    expect(text).toContain("نور (إنت)");
    expect(mainButton(html)).toContain("ضيف اللي تريده");
    expect(text).toContain("المجموع 85,000 د.ع");
    expect(text).toContain("إنت اللي تدفع؟ اطلبها كلها سوا");
  });

  it("sends whoever added nothing to the store, not to an empty cart", async () => {
    const { html, text } = await page(1, groupRow([ALI, ["نور"]]));
    expect(text).toContain("بعد ماكو شي ضيف اللي تريده");
    expect(html).not.toContain("غيّر قطعك");
    expect(html).not.toContain('href="/cart"');
  });

  it("says what sold out and what is left, and counts neither", async () => {
    const { text } = await page(0, undefined, [onShelf(A, { storefront_stock: 1 }), onShelf(B, { display_name: hers, storefront_sold_out: true })]);
    expect(text).toContain("بقى منها 1 بس");
    expect(text).toContain("خلصت، شلناها من السلة");
    expect(text).toContain("تدفع عند الباب 35,000 د.ع");
  });

  it("tells a thirteenth that it is full before they write a name", async () => {
    const twelve = Array.from({ length: 12 }, (_, i) => [`ضيف ${i}`] as const);
    const { html, text } = await page(null, groupRow(twelve));
    expect(text).toContain("السلة امتلت، بيها 12 شخص. خلي واحد منهم يضيفلك.");
    expect(html).not.toContain("<input");
  });

  it("speaks to a woman in a shop for women", async () => {
    const toAMan = ({ html }: { html: string }) => html.split(/<[^>]+>/).filter((line) => saidToHer(line) !== line);
    const views = async () => [await page(null), await page(0, groupRow([ALI])), await page(0), await page(1), await page(1, groupRow([ALI, ["نور"]]))];
    for (const view of await views()) expect(toAMan(view)).not.toEqual([]);
    voice = TO_HER;
    for (const view of await views()) expect(toAMan(view)).toEqual([]);
  });

  it("holds nothing the link should not give away", async () => {
    for (const person of [null, 0, 1]) {
      const { html } = await page(person);
      for (const secret of [BASKET_ID, "person-", "key_hash", phoneOf(0).split(".")[2], phoneOf(1).split(".")[2]]) expect(html).not.toContain(secret);
    }
  });
});

describe("a basket that is over", () => {
  const ordered = { ordered_at: new Date().toISOString(), order_id: "o1", ordered_by: "person-0" };
  const order = (over: Row = {}): Row => ({
    id: "o1", tenant_id: TENANT, price: "77000", delivery_fee: "5000", discount_amount: "3000", deleted_at: null,
    items: [{ product_id: A, variant_id: null, price: "30000", quantity: 2 }, { product_id: B, variant_id: null, price: "20000", quantity: 1 }], ...over,
  });

  it("takes the one who pays to their order", async () => {
    M.grants = [{ orderId: "o1" }];
    // Their place in the basket is gone with the order.
    const { html, text } = await page(null, groupRow([ALI, NOOR], ordered), undefined, [order()]);
    expect(text).toContain("انطلبت سلة علي");
    expect(text).toContain("توصيلة وحدة لشخصين.");
    expect(text).toContain("الخصم − 3,000 التوصيل، مرة وحدة للكل 5,000 تدفع عند الباب 82,000 د.ع");
    expect(html).toContain('href="/my-order"');
    expect(html).not.toMatch(/غيّر قطعك|دز الرابط|bg-bk-primary/);
  });

  it("tells the others in whose name it comes, and nothing more about the order", async () => {
    M.grants = [{ orderId: "another" }];
    const { html, text } = await page(1, groupRow([ALI, NOOR], ordered), undefined, [order()]);
    expect(text).toContain("توصيلة وحدة لشخصين، باسم علي.");
    expect(text).toContain("المجموع 82,000 د.ع");
    expect(html).not.toMatch(/my-order|تدفع عند الباب|o1/);
    expect(text).toContain("شوف المتجر");
  });

  it("points to the shop's chat when the order was deleted since", async () => {
    const { html, text } = await page(1, groupRow([ALI, NOOR], { ...ordered, order_id: null }));
    expect(text).toContain("انطلبت سلة علي");
    expect(html).toContain("https://wa.me/9647801234567");
  });

  it("leaves everybody their own pieces when its time ran out", async () => {
    const late = groupRow([ALI, NOOR], { expires_at: new Date(Date.now() - 1000).toISOString() });
    const member = await page(1, late);
    expect(member.text).toContain("خلص وقت سلة علي قطعك بقت بسلتك.");
    expect(member.html).toContain('href="/cart"');
    const visitor = await page(null, late);
    expect(visitor.text).toContain("السلة تبقى 3 أيام من آخر شي ينضاف بيها.");
    expect(visitor.html).not.toMatch(/<input|\/cart/);
  });

  it("is a page of the shop like any other when the code is unknown", async () => {
    M.client = createFakeSupabase({ group_baskets: [] }).client;
    await expect(GroupBasketPage({ params })).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  });
});

describe("the card in the chat", () => {
  it("invites while it is open, with a picture of this version of it, and is the shop's own after", async () => {
    await page(null);
    const open = await generateMetadata({ params });
    expect(open).toMatchObject({
      robots: { index: false, follow: false },
      referrer: "no-referrer",
      openGraph: { title: "سلة علي: ضيف اللي تريده", description: "شنايدر، توصيلة وحدة للكل", images: [{ type: "image/jpeg", url: `https://shop.example/share-picture/group/${CODE}/7` }] },
    });
    await page(null, groupRow([ALI], { ordered_at: new Date().toISOString() }));
    const closed = await generateMetadata({ params });
    expect(closed.openGraph).toMatchObject({ title: "شنايدر" });
    expect(JSON.stringify(closed)).not.toContain("share-picture/group");
    expect(closed.robots).toEqual({ index: false, follow: false });
  });
});
