import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { BACKEND_URL, db, rows, storeUrl } from "../src/backend";
import { cameraLookingAt } from "../src/fake-camera";
import { addProduct, openShop, type Product, type Shop } from "../src/shop";
import { expect, test } from "../src/test";

const CODE = "6291106480023";

test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH, args: cameraLookingAt(CODE) } });

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

/** A product with a photo of the merchant's own on it. */
async function photographed(shop: Shop, name: string): Promise<Product & { photo: string }> {
    const product = await addProduct(shop, { name });
    const path = `gallery/${product.id}/${randomUUID()}.png`;
    await rows(shop.owner.api.storage.from("product-images").upload(path, PNG, { contentType: "image/png" }));
    const photo = `${BACKEND_URL}/storage/v1/object/public/product-images/${path}`;
    await rows(db.from("products").update({ image_url: photo }).eq("id", product.id).select("id"));
    return { ...product, photo };
}

const mainPhoto = async (productId: string): Promise<string | null> =>
    (await rows<{ data: { image_url: string | null } | null; error: { message: string } | null }>(db.from("products").select("image_url").eq("id", productId).single())).image_url;

interface Try { id: string; status: string; background: string; result_url: string | null }
const triesOf = (productId: string): Promise<Try[]> =>
    rows(db.from("product_photo_edits").select("id, status, background, result_url").eq("product_id", productId).order("created_at"));

async function openPhotos(page: Page): Promise<void> {
    await page.goto("/products/photos");
    // A phone's first visit says the shop is ready before it opens the app.
    await page.getByRole("button", { name: "افتح التطبيق" }).click();
}

/** The product's row on the photo page, by what it says to do next. */
const nextRow = (page: Page, name: string, step: string): Locator => page.locator(`[data-testid="next-row"][data-step="${step}"]`).filter({ hasText: name });

/** Four photos of a product, asked for from its own row. */
async function startSet(page: Page, name: string): Promise<void> {
    await nextRow(page, name, "make").getByRole("button", { name }).first().click();
    await page.getByRole("radio", { name: "طقم 4 صور" }).click();
    await page.getByRole("button", { name: "سوّي الطقم" }).click();
}

test("new photos of two products are compared: one is used and taken back, one is not wanted", async ({ people }) => {
    const shop = await openShop();
    const oud = await photographed(shop, "عطر العود");
    const musk = await photographed(shop, "عطر المسك");
    const page = await people.merchantOnPhone(shop.owner);
    await openPhotos(page);

    await page.getByRole("button", { name: "المتجر كله سوا" }).click();
    await expect(page.getByTestId("next-row")).toHaveCount(0);
    await page.getByRole("radio", { name: "صور نظيفة" }).click();
    await page.getByRole("radio", { name: "رملي" }).click();
    await page.getByRole("button", { name: "سوّي الصورتين" }).click();

    // Nobody waits at the screen: the list says it is being done, and then that it can be chosen.
    for (const { name } of [oud, musk]) await expect(nextRow(page, name, "choose")).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: /جاهزة.*اختار$/ }).click();

    // The new one slides in by itself; the merchant's own is one tap away, and both can be looked at up close.
    const stage = page.getByTestId("compare-stage");
    const useIt = page.getByRole("button", { name: "استعملها بالمتجر" });
    await expect(useIt).toBeEnabled();
    const [first] = await triesOf(oud.id);
    const [second] = await triesOf(musk.id);
    expect(first).toMatchObject({ background: "sand", status: "ready" });
    const shownFirst = (await stage.getAttribute("data-shown")) === first.id ? { product: oud, one: first, other: musk } : { product: musk, one: second, other: oud };
    await expect(stage).toHaveAttribute("data-shown", shownFirst.one.id);
    // Beside the edge between the two, which takes the finger for itself.
    await page.getByRole("button", { name: "كبّر الصورة" }).click({ position: { x: 60, y: 60 } });
    await page.getByRole("button", { name: "صورتك", exact: true }).click();
    await expect(stage).toHaveAttribute("data-shown", "mine");
    await page.getByRole("button", { name: "صغّر الصورة" }).click();
    await page.getByRole("button", { name: "الجديدة", exact: true }).click();
    await expect(stage).toHaveAttribute("data-shown", shownFirst.one.id);
    expect(await mainPhoto(shownFirst.product.id)).toBe(shownFirst.product.photo);

    await useIt.click();
    await expect.poll(() => mainPhoto(shownFirst.product.id)).toContain(`/ai-${shownFirst.one.id}.jpg`);
    await expect(page.getByText(shownFirst.other.name)).toBeVisible();
    await page.getByRole("button", { name: "خلّي صورتي" }).click();
    await expect(page.getByTestId("compare-end")).toContainText("صورة صارت احترافية");
    await expect.poll(async () => (await triesOf(shownFirst.other.id)).map((one) => one.status)).toEqual(["dismissed"]);
    expect(await mainPhoto(shownFirst.other.id)).toBe(shownFirst.other.photo);

    // His own photo comes back with one tap, and the new one again with another.
    await page.getByRole("button", { name: "سوّي صور ثانية" }).click();
    await page.getByRole("radio", { name: "صور نظيفة" }).click();
    await page.getByRole("button", { name: "رجّع صورتي" }).click();
    await expect.poll(() => mainPhoto(shownFirst.product.id)).toBe(shownFirst.product.photo);
    await page.getByRole("button", { name: "رجّع الجديدة" }).click();
    await expect.poll(() => mainPhoto(shownFirst.product.id)).toContain(`/ai-${shownFirst.one.id}.jpg`);
});

test("a photo shot on the shelf walk is made professional by itself", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop, { name: "عطر العنبر" });
    await rows(db.from("products").update({ barcode: CODE }).eq("id", product.id).select("id"));
    const page = await people.merchantOnPhone(shop.owner);
    await openPhotos(page);

    await page.getByRole("button", { name: "صوّر على الرف" }).click();
    await expect(page.getByText("انعرف من الباركود، هسه صوّره")).toBeVisible();
    await page.getByRole("button", { name: "صوّر", exact: true }).click();
    await page.getByRole("button", { name: "خلّيها احترافية" }).click();
    await page.getByRole("button", { name: "سوّيها" }).click();
    await expect(page.getByRole("button", { name: "راح تصير احترافية" })).toBeVisible();
    await page.getByRole("button", { name: "المنتج اللي بعده" }).click();
    await page.getByRole("button", { name: "سدّ الكاميرا" }).click();

    // The shot itself goes on the product first; the new one waits for a yes.
    await expect(page.getByTestId("ready-card")).toContainText("صور منتج جاهزة", { timeout: 40_000 });
    const own = await mainPhoto(product.id);
    expect(own).toContain(`gallery/${product.id}/`);
    expect(own).not.toContain("/ai-");
    await nextRow(page, "عطر العنبر", "choose").getByRole("button").first().click();
    await page.getByRole("button", { name: "استعملها بالمتجر" }).click();
    await expect.poll(() => mainPhoto(product.id)).toContain("/ai-");
});

test("one shot becomes a set: a place in his own words is added, the ticked ones go on the product together", async ({ people }) => {
    const shop = await openShop();
    const product = await photographed(shop, "عطر الياسمين");
    const page = await people.merchantOnPhone(shop.owner);
    await openPhotos(page);

    await startSet(page, product.name);
    await page.getByRole("button", { name: /جاهزة.*اختار$/ }).click({ timeout: 30_000 });
    const ready = page.locator('[data-testid="set-tile"][data-state="ready"]');
    await expect(ready).toHaveCount(4, { timeout: 30_000 });

    await page.getByRole("button", { name: "ضيف مشهد أو زاوية" }).click();
    await page.getByLabel("أو اكتب المكان بكلماتك").fill("يم الشباك والشمس داخلة");
    await page.getByRole("button", { name: "سوّيها" }).click();
    await expect(page.getByTestId("add-look")).toBeHidden();
    await expect(ready).toHaveCount(5, { timeout: 30_000 });

    // One is looked at up close and picked there, two are ticked in the grid.
    await page.getByRole("button", { name: "كبّر: من الجانب" }).click();
    await page.getByTestId("set-viewer").getByRole("button", { name: "أريد هاي" }).click();
    await page.getByTestId("set-viewer").getByRole("button", { name: "سدّ" }).click();
    await page.getByRole("button", { name: "اختار: نظيفة" }).click();
    await page.getByRole("button", { name: "اختار: يم الشباك والشمس داخلة" }).click();
    expect(await mainPhoto(product.id)).toBe(product.photo);
    await page.getByRole("button", { name: "استعمل 3 صور" }).click();
    await expect(page.getByTestId("compare-end")).toContainText("صور صارت احترافية");

    const looks = await rows<{ data: { look: string; status: string; result_url: string }[] | null; error: { message: string } | null }>(
        db.from("product_photo_edits").select("look, status, result_url").eq("product_id", product.id),
    );
    const used = looks.filter(({ status }) => status === "kept");
    expect(used.map(({ look }) => look).sort()).toEqual(["clean", "side", "words"]);
    expect(looks.filter(({ status }) => status === "dismissed").map(({ look }) => look).sort()).toEqual(["auto", "close"]);
    expect(await mainPhoto(product.id)).toBe(used.find(({ look }) => look === "clean")?.result_url);
    const strip = await rows<{ data: { image_url: string }[] | null; error: { message: string } | null }>(db.from("product_images").select("image_url").eq("product_id", product.id));
    const onStrip = strip.map(({ image_url }) => image_url);
    for (const { look, result_url } of used) if (look !== "clean") expect(onStrip).toContain(result_url);
});

test("a pack is bought from the wallet, and a whole set takes two of it", async ({ people }) => {
    const shop = await openShop();
    const product = await photographed(shop, "عطر الورد");
    await rows(db.from("wallet").update({ balance_iqd: 6000 }).eq("tenant_id", shop.id).select("id"));
    // Its five free ones were used before.
    const used = Array.from({ length: 5 }, () => {
        const id = randomUUID();
        return { id, tenant_id: shop.id, source_url: "own", replaces_url: "own", background: "studio", status: "kept", result_url: `used-${id}`, paid_with: "free", kept_at: "2026-01-01T00:00:00Z" };
    });
    await rows(db.from("product_photo_edits").insert(used).select("id"));
    const walletOf = async () =>
        (await rows<{ data: { balance_iqd: number } | null; error: { message: string } | null }>(db.from("wallet").select("balance_iqd").eq("tenant_id", shop.id).single())).balance_iqd;

    const page = await people.merchantOnPhone(shop.owner);
    await openPhotos(page);
    const balance = page.getByTestId("balance");
    await balance.click();
    await page.getByTestId("pack-sheet").getByRole("radio", { name: /^10 صور/ }).click();
    await page.getByTestId("pack-sheet").getByRole("button", { name: /^اشتري بـ/ }).click();
    await expect(balance).toContainText("باقيلك 10");
    expect(await walletOf()).toBe(4000);

    await startSet(page, product.name);
    await page.getByRole("button", { name: /جاهزة.*اختار$/ }).click({ timeout: 30_000 });
    await expect(page.locator('[data-testid="set-tile"][data-state="ready"]')).toHaveCount(4, { timeout: 30_000 });
    for (const look of ["نظيفة", "بمكان يناسبه", "من الجانب", "من قريب"]) await page.getByRole("button", { name: `اختار: ${look}` }).click();
    await expect(page.getByText("تنحسب 2 من رصيدك، ويبقالك 8.")).toBeVisible();
    await page.getByRole("button", { name: "استعمل 4 صور" }).click();
    await expect(page.getByTestId("compare-end")).toContainText("صور صارت احترافية");
    expect(await walletOf()).toBe(4000);
});

test("the button on the product's own page makes the photo, the bell says when it is ready, and leads to the choice", async ({ people }) => {
    const shop = await openShop();
    const product = await photographed(shop, "عطر النرجس");
    const page = await people.merchantOnPhone(shop.owner);
    await page.goto(`/products/${product.id}/edit`);
    await page.getByRole("button", { name: "افتح التطبيق" }).click();
    await page.getByRole("button", { name: "خلّيها احترافية" }).click();

    await expect(page).toHaveURL(/step=make/);
    await page.getByRole("button", { name: "سوّي الصورة" }).click();
    await expect(page).toHaveURL(new RegExp(`/products/${product.id}/edit$`));

    await expect
        .poll(async () => (await rows(db.from("notifications").select("type, recipient_id").eq("tenant_id", shop.id).eq("type", "product.photos_ready"))).length, { timeout: 30_000 })
        .toBe(1);
    await page.goto("/products/photos?step=ready");
    await expect(page).toHaveURL(new RegExp(`step=compare&p=${product.id}`));
    await page.getByRole("button", { name: "استعملها بالمتجر" }).click();
    await expect.poll(() => mainPhoto(product.id)).toContain("/ai-");
});

test("the whole shop gets photos in the place the merchant wrote once, with the full price first", async ({ people }) => {
    const shop = await openShop();
    const products = [await photographed(shop, "عطر العود"), await photographed(shop, "عطر المسك"), await photographed(shop, "عطر الورد")];
    const page = await people.merchantOnPhone(shop.owner);
    await openPhotos(page);

    // All of it is picked, in the shop's own look, before anything is tapped.
    await page.getByRole("button", { name: "المتجر كله سوا" }).click();
    await page.getByRole("button", { name: "اختار ستايلك" }).click();
    await page.getByRole("radio", { name: "وردي" }).click();
    await page.getByRole("radio", { name: "اكتبه بنفسك" }).click();
    await page.getByLabel("شلون تتخيل المكان؟").fill("على طاولة خشب يم الشباك");
    await page.getByRole("radio", { name: "احترافية" }).click();
    await page.getByRole("button", { name: "خلّيه لكل صوري الجديدة" }).click();
    await expect(page.getByTestId("pro-photos")).toBeVisible();
    expect(await rows(db.from("photo_shop_looks").select("background, place, words, feel").eq("tenant_id", shop.id))).toEqual([{ background: "rose", place: "words", words: "على طاولة خشب يم الشباك", feel: "pro" }]);

    // Back from choosing the look, the products are picked as before.
    await expect(page.getByTestId("many-price")).toContainText("3 مجانية");
    await page.getByRole("button", { name: "سوّي 3 صور" }).click();
    await expect(page.getByTestId("ready-card")).toContainText("صور 3 منتجات جاهزة", { timeout: 40_000 });
    for (const { id, photo } of products) {
        expect(await rows(db.from("product_photo_edits").select("status, look, background").eq("product_id", id))).toEqual([{ status: "ready", look: "auto", background: "rose" }]);
        expect(await mainPhoto(id)).toBe(photo);
    }
});

test("what is wrong with a new photo goes with the next try", async ({ people }) => {
    const shop = await openShop();
    const product = await photographed(shop, "عطر النعناع");
    const page = await people.merchantOnPhone(shop.owner);
    await openPhotos(page);
    await nextRow(page, product.name, "make").getByRole("button", { name: product.name }).first().click();
    await page.getByRole("button", { name: "سوّي الصورة" }).click();
    await page.getByRole("button", { name: /جاهزة.*اختار$/ }).click({ timeout: 30_000 });
    await page.getByRole("button", { name: /سوّيها من جديد/ }).click();
    await page.getByRole("button", { name: "الكتابة غلط" }).click();
    await page.getByTestId("pro-sheet").getByRole("button", { name: "سوّيها" }).click();
    await expect.poll(async () => rows(db.from("product_photo_edits").select("fix, status").eq("product_id", product.id).order("created_at")), { timeout: 30_000 }).toEqual([
        { fix: null, status: "ready" },
        { fix: "writing", status: "ready" },
    ]);
});

test("on a computer the photos of all products are used together, but for the ones taken off", async ({ people }) => {
    const shop = await openShop();
    const oud = await photographed(shop, "عطر العود");
    const musk = await photographed(shop, "عطر المسك");
    const page = await people.merchant(shop.owner);
    await page.goto("/products/photos");
    for (const { name } of [oud, musk]) {
        await nextRow(page, name, "make").getByRole("button", { name }).first().click();
        await page.getByRole("button", { name: "سوّي الصورة" }).click();
        await expect(nextRow(page, name, "choose")).toBeVisible({ timeout: 30_000 });
    }
    await page.getByRole("button", { name: /جاهزة.*اختار$/ }).click();
    await expect(page.getByTestId("review-row")).toHaveCount(2);
    await page.getByTestId("review-row").and(page.getByRole("region", { name: musk.name })).getByRole("button", { pressed: true }).click();
    await page.getByRole("button", { name: /^استعمل صورة وحدة/ }).click();

    await expect.poll(() => mainPhoto(oud.id)).toContain("/ai-");
    await expect(page.getByTestId("review-row")).toHaveCount(1);
    expect(await mainPhoto(musk.id)).toBe(musk.photo);
});

/** People who looked at a product at that time, the first of them ordering it. */
async function visits(shop: Shop, productId: string, day: number, seen: number, bought: number): Promise<void> {
    const at = new Date(Date.now() + day * 86_400_000).toISOString();
    const event = (n: number, event_type: string) => ({ tenant_id: shop.id, visitor_key: `${day}-${n}`, event_type, product_id: productId, created_at: at });
    await rows(db.from("storefront_events").insert(Array.from({ length: seen }, (_, n) => [event(n, "view_product"), ...(n < bought ? [event(n, "purchase")] : [])]).flat()).select("id"));
}

/** The shop's own photo gives way to a new one, five days ago. */
async function changedPhoto({ id, photo }: Product & { photo: string }, shop: Shop): Promise<string> {
    const edit = randomUUID();
    const fresh = photo.replace(/[^/]+$/, `ai-${edit}.jpg`);
    await rows(shop.owner.api.storage.from("product-images").upload(fresh.split("/product-images/")[1], PNG, { contentType: "image/png" }));
    await rows(db.from("product_photo_edits").insert({ id: edit, tenant_id: shop.id, product_id: id, source_url: photo, replaces_url: photo, background: "studio", status: "kept", result_url: fresh, paid_with: "free", kept_at: new Date().toISOString() }).select("id"));
    await rows(db.from("products").update({ image_url: fresh }).eq("id", id).select("id"));
    const changed = new Date(Date.now() - 5 * 86_400_000).toISOString();
    await rows(db.from("product_photo_changes").update({ started_at: changed, before_ends_at: changed }).eq("product_id", id).select("id"));
    return fresh;
}

test("two products are photographed together, and the store sells them together with that photo", async ({ people }) => {
    const shop = await openShop();
    const oud = await photographed(shop, "عطر العود");
    const musk = await photographed(shop, "عطر المسك");
    const page = await people.merchantOnPhone(shop.owner);
    await openPhotos(page);

    await page.getByTestId("offer-card").getByRole("button").click();
    for (const { name } of [oud, musk]) await page.getByTestId("offer-pick").getByRole("button", { name }).click();
    await page.getByRole("button", { name: "سوّيهم بصورة وحدة" }).click();
    const use = page.getByRole("button", { name: "سوّي العرض بهاي الصورة" });
    await expect(use).toBeEnabled({ timeout: 30_000 });

    // More than one by one is no offer.
    const price = page.getByLabel("سعرهم سوا");
    await price.fill("60000");
    await expect(use).toBeDisabled();
    await price.fill("٤٠٠٠٠");
    await use.click();
    await expect(page.getByTestId("photos-home")).toBeVisible();

    const [picture] = await rows<{ data: { status: string; result_url: string }[] | null; error: { message: string } | null }>(db.from("product_photo_edits").select("status, result_url").eq("tenant_id", shop.id).eq("look", "together"));
    expect(picture.status).toBe("kept");
    // The products keep their own photos.
    expect([await mainPhoto(oud.id), await mainPhoto(musk.id)]).toEqual([oud.photo, musk.photo]);

    const shopper = await people.shopper();
    await shopper.goto(storeUrl(shop.slug, `/products/${oud.id}`));
    const offer = shopper.locator("[data-offer-picture]");
    await expect(offer).toContainText("40,000");
    await expect(offer).toContainText(musk.name);
    await expect(offer.locator("img").first()).toHaveAttribute("src", new RegExp(picture.result_url.split("/").pop() ?? "missing"));

    // It can be taken off again; the offer itself stays.
    await page.getByTestId("offer-card").getByRole("button").click();
    await page.getByRole("button", { name: "شيل الصورة" }).click();
    await expect(page.getByRole("button", { name: "شيل الصورة" })).toHaveCount(0);
    await expect(page.getByTestId("offer-row")).toContainText("40,000");
});

test("a new photo that sells more is news, one that sells less goes back, and a fair test shows each visitor one of the two", async ({ people }) => {
    const shop = await openShop();
    const won = await photographed(shop, "عطر العود");
    const lost = await photographed(shop, "عطر المسك");
    const [wonNew, lostNew] = [await changedPhoto(won, shop), await changedPhoto(lost, shop)];
    await visits(shop, won.id, -10, 200, 4);
    await visits(shop, won.id, -2, 300, 20);
    await visits(shop, lost.id, -10, 200, 20);
    await visits(shop, lost.id, -2, 300, 6);
    const page = await people.merchantOnPhone(shop.owner);
    await openPhotos(page);

    const news = page.getByTestId("sold-news");
    await expect(news).toContainText("الصورة الجديدة تبيع أكثر");
    await news.getByRole("button").first().click();
    await expect(page.getByTestId("sold-page")).toContainText("20 طلب من 300 زائر");

    await page.getByRole("button", { name: "جرّب الصورتين" }).click();
    await expect(page.getByTestId("sold-test")).toBeVisible();
    // Visitors by the dozen: each keeps one photo, and both are seen.
    const seen = new Set<string>();
    for (let n = 0; n < 12 && seen.size < 2; n += 1) {
        const shopper = await people.shopper();
        await shopper.goto(storeUrl(shop.slug, `/products/${won.id}`));
        const shows = async () => {
            const html = await shopper.locator("main").innerHTML();
            return [won.photo, wonNew].filter((url) => html.includes(url.split("/").pop() ?? url));
        };
        await expect.poll(async () => (await shows()).length).toBeGreaterThan(0);
        const first = (await shows())[0];
        await shopper.reload();
        await expect.poll(async () => (await shows())[0]).toBe(first);
        seen.add(first);
    }
    expect(seen).toEqual(new Set([won.photo, wonNew]));
    await page.getByRole("button", { name: "وقّف التجربة" }).click();
    await expect(page.getByTestId("sold-test")).toHaveCount(0);
    await page.getByRole("button", { name: "رجوع", exact: true }).click();

    // The bad news comes next, and his own photo with it.
    expect(await mainPhoto(lost.id)).toBe(lostNew);
    await expect(news).toContainText("هالمرة صورتك أحسن");
    await page.getByTestId("sold-badge").filter({ hasText: "صورتك أحسن" }).click();
    await page.getByRole("button", { name: "رجّع صورتي، بلا فلوس" }).click();
    await expect.poll(() => mainPhoto(lost.id)).toBe(lost.photo);
});
