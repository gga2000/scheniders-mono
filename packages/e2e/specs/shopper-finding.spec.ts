import { db, rows, storeUrl } from "../src/backend";
import { addProduct, changeStore, openShop, uniquePhone, type Shop } from "../src/shop";
import { expect, test, type } from "../src/test";

/** Turns the parts of the "helping shoppers" screen on or off, as its switches save them. */
async function setFinding(shop: Shop, finding: Record<string, unknown>): Promise<void> {
    const tenant: { store_config_v2: Record<string, unknown> & { commerce?: object } } = await rows(
        db.from("tenants").select("store_config_v2").eq("id", shop.id).single(),
    );
    const config = tenant.store_config_v2;
    await rows(
        db.from("tenants").update({ store_config_v2: { ...config, commerce: { ...config.commerce, finding } } }).eq("id", shop.id).select("id"),
    );
}

test("a shopper asks about a product, the shop answers, and the next shopper reads it", async ({ people }) => {
    const shop = await openShop();
    await setFinding(shop, { questions: true });
    const product = await addProduct(shop, { name: "عطر الورد" });
    const second = await addProduct(shop, { name: "عطر العود" });
    const phone = uniquePhone();

    const page = await people.shopper();
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await page.getByText("اسأل عن المنتج").click();
    await type(page.getByLabel("سؤالك"), `شكد يثبت؟ رقمي ${phone}`);
    await page.getByRole("button", { name: "دز السؤال" }).click();
    await expect(page.getByText("سؤالك وصل للمتجر، والجواب يطلع هنا.")).toBeVisible();

    const merchant = await people.merchant(shop.owner);
    await merchant.goto("/store/questions");
    await expect(merchant.getByText("شكد يثبت؟")).toBeVisible();
    await type(merchant.getByRole("textbox", { name: "اكتب جوابك" }), "يثبت من 6 إلى 8 ساعات.");
    await merchant.getByRole("button", { name: "احفظ الجواب" }).click();
    await expect(merchant.getByText("ماكو سؤال ينتظر جوابك.")).toBeVisible();

    const saved: { question: string; phone: string; answer: string; is_public: boolean } = await rows(
        db.from("product_questions").select("question, phone, answer, is_public").eq("tenant_id", shop.id).single(),
    );
    // The number typed inside the question left it, so it can never show in the store.
    expect(saved.question).not.toMatch(/\d{5}/);
    expect(saved.phone.slice(-10)).toBe(phone.slice(-10));
    expect(saved).toMatchObject({ answer: "يثبت من 6 إلى 8 ساعات.", is_public: true });

    // The other product was never opened, so this visit reads the shop's answers fresh.
    await rows(db.from("product_questions").update({ product_id: second.id }).eq("tenant_id", shop.id).select("id"));
    const next = await people.shopper();
    await next.goto(storeUrl(shop.slug, `/products/${second.id}`));
    await expect(next.getByText("يثبت من 6 إلى 8 ساعات.")).toBeVisible();
    expect(await next.content()).not.toContain(phone.slice(-9));
});

test("a search that finds nothing offers what is close and takes the shopper's request", async ({ people }) => {
    const shop = await openShop();
    await addProduct(shop, { name: "بيرسيفيرون" });
    await addProduct(shop, { name: "ساعة جلد" });
    const phone = uniquePhone();

    const page = await people.shopper();
    await page.goto(storeUrl(shop.slug, `/search?q=${encodeURIComponent("برسفرون")}`));
    await expect(page.getByText("قريب منه عدنا")).toBeVisible();
    await expect(page.getByRole("link", { name: /بيرسيفيرون/ }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /ساعة جلد/ })).toHaveCount(0);
    await type(page.getByLabel(/رقمك حتى نخبرك/), phone);
    await page.getByRole("button", { name: "دز طلبي" }).click();
    await expect(page.getByText("طلبك وصل للمتجر.")).toBeVisible();

    const merchant = await people.merchant(shop.owner);
    await merchant.goto("/store/questions");
    await expect(merchant.getByText("برسفرون")).toBeVisible();
    // Telling the shopper on WhatsApp is all there is to do: it closes the request too.
    const chat = merchant.context().waitForEvent("request", (request) => request.url().startsWith("https://wa.me/"));
    await merchant.getByRole("button", { name: "خبره صار عدنا" }).click();
    expect((await chat).url()).toContain(phone.slice(-10));
    await expect(merchant.getByText(/ماكو شي جديد/)).toBeVisible();
    const wish: { handled_at: string | null; phone: string } = await rows(
        db.from("product_wishes").select("handled_at, phone").eq("tenant_id", shop.id).single(),
    );
    expect(wish.handled_at).not.toBeNull();
    expect(wish.phone.slice(-10)).toBe(phone.slice(-10));
});

test("the products page takes a request the moment its search finds nothing", async ({ people }) => {
    const shop = await openShop();
    await addProduct(shop, { name: "بيرسيفيرون" });
    await addProduct(shop, { name: "ساعة جلد" });

    const page = await people.shopper();
    await page.goto(storeUrl(shop.slug, "/products"));
    const products = page.locator("[data-catalog-grid]");
    await type(products.getByRole("searchbox"), "برسفرون");
    await expect(products.getByText("قريب منه عدنا")).toBeVisible();
    await expect(products.getByText("ساعة جلد")).toHaveCount(0);
    await products.getByRole("button", { name: "دز طلبي" }).click();
    await expect(products.getByText("طلبك وصل للمتجر.")).toBeVisible();
    const wish = await rows(db.from("product_wishes").select("searched, wanted, phone").eq("tenant_id", shop.id).single());
    expect(wish).toEqual({ searched: "برسفرون", wanted: "برسفرون", phone: null });
    await products.getByRole("button", { name: "شوف كل المنتجات" }).click();
    await expect(products.getByText("ساعة جلد")).toBeVisible();
});

test("the home page shows the products in the ads and the ones this phone opened", async ({ people }) => {
    const shop = await openShop();
    const inAd = await addProduct(shop, { name: "عطر الإعلان" });
    const opened = await addProduct(shop, { name: "عطر شفته" });
    await rows(db.from("store_ad_products").insert({ tenant_id: shop.id, product_id: inAd.id, position: 0 }).select("product_id"));

    const page = await people.shopper();
    await page.goto(storeUrl(shop.slug, `/products/${opened.id}`));
    await expect.poll(async () => (await page.context().cookies()).some((c) => c.name === "fm_seen" && c.value.includes(opened.id))).toBe(true);
    await page.goto(storeUrl(shop.slug));
    const shelf = (title: string) => page.locator("section").filter({ has: page.getByRole("heading", { name: title }) });
    await expect(shelf("شفته بالإعلان؟").getByRole("link", { name: /عطر الإعلان/ }).first()).toBeVisible();
    const seen = shelf("شفتها قبل شوية");
    await expect(seen.getByRole("link", { name: /عطر شفته/ }).first()).toBeVisible();
    await seen.getByRole("button", { name: "امسح المنتجات اللي شفتها" }).click();
    await expect(seen).toHaveCount(0);
    expect((await page.context().cookies()).some((c) => c.name === "fm_seen" && c.value !== "")).toBe(false);
});

test("a product opened from far down a page starts at its top, and back returns to the same place", async ({ people }) => {
    const shop = await openShop();
    for (const name of ["عطر الورد", "عطر العود", "عطر المسك", "عطر العنبر", "عطر الياسمين", "عطر الليمون"]) await addProduct(shop, { name });
    // Without the line above it the header is the first thing on the page, and it never leaves the screen.
    const noLine = { id: "line", type: "announcement_bar", enabled: false, base: {} };
    await changeStore(shop, (saved) => ({ ...saved, globals: { ...(saved.globals as object), promo_bar: noLine } }));
    const page = await people.shopper();
    const place = () => page.evaluate(() => Math.round(window.scrollY));

    await page.goto(storeUrl(shop.slug));
    // Where the shopper taps: the test's own click scrolls the card into view first.
    await page.evaluate(() => addEventListener("click", () => sessionStorage.setItem("tapped at", String(Math.round(scrollY))), { capture: true, once: true }));
    await page.locator("main a[href*='/products/']").last().click();
    await page.waitForURL(/\/products\//);
    const tapped = Number(await page.evaluate(() => sessionStorage.getItem("tapped at")));
    expect(tapped).toBeGreaterThan(400);
    await expect.poll(place).toBe(0);

    await page.goBack();
    await page.waitForURL((url) => !url.pathname.includes("/products/"));
    await expect.poll(place).toBe(tapped);
});

test("back from a product returns to a home page that carries the list with its filters", async ({ people }) => {
    const shop = await openShop();
    await addProduct(shop, { name: "عطر الورد" });
    // The products page waits for its list behind a loading screen. A home page starts all at once, the list first.
    await changeStore(shop, (saved) => ({
        ...saved,
        pages: (saved.pages as { page_id: string; sections: { type: string; base: object }[] }[]).map((page) => ({
            ...page,
            sections: page.sections.map((section) =>
                page.page_id === "home" && section.type === "product_grid" ? { ...section, base: { ...section.base, catalog_controls: true } } : section,
            ),
        })),
    }));
    const page = await people.shopper();
    const filters = page.locator("[data-catalog-tools]");

    await page.goto(storeUrl(shop.slug));
    await expect(filters).toBeVisible();
    await page.locator("main a[href*='/products/']").filter({ hasText: "عطر الورد" }).first().click();
    await page.waitForURL(/\/products\/./);
    await expect(filters).toHaveCount(0);

    await page.goBack();
    await expect(filters).toBeVisible();
});
