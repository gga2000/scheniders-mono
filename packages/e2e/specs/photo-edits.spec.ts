import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { BACKEND_URL, db, rows } from "../src/backend";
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

test("new photos of two products are compared: one is used and taken back, one is not wanted", async ({ people }) => {
    const shop = await openShop();
    const oud = await photographed(shop, "عطر العود");
    const musk = await photographed(shop, "عطر المسك");
    const page = await people.merchantOnPhone(shop.owner);
    await openPhotos(page);

    await page.getByTestId("pro-card").click();
    await page.getByRole("button", { name: oud.name }).click();
    await page.getByRole("button", { name: musk.name }).click();
    await page.getByRole("radio", { name: "رملي" }).click();
    await page.getByRole("button", { name: "سوّي الصورتين" }).click();

    // The new one slides in by itself; the merchant's own is one tap away, and both can be looked at up close.
    const stage = page.getByTestId("compare-stage");
    const useIt = page.getByRole("button", { name: "استعمل الجديدة" });
    await expect(useIt).toBeEnabled({ timeout: 30_000 });
    const [first] = await triesOf(oud.id);
    const [second] = await triesOf(musk.id);
    expect(first).toMatchObject({ background: "sand", status: "ready" });
    const shownFirst = (await stage.getAttribute("data-shown")) === first.id ? { product: oud, one: first, other: musk } : { product: musk, one: second, other: oud };
    await expect(stage).toHaveAttribute("data-shown", shownFirst.one.id);
    await page.getByRole("button", { name: "كبّر الصورة" }).click();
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

    await page.getByRole("button", { name: "ابدأ الجولة على الرف" }).click();
    await expect(page.getByText("انعرف من الباركود، هسه صوّره")).toBeVisible();
    await page.getByRole("button", { name: "صوّر", exact: true }).click();
    await page.getByRole("button", { name: "خلّيها احترافية" }).click();
    await page.getByRole("button", { name: "سوّيها" }).click();
    await expect(page.getByRole("button", { name: "راح تصير احترافية" })).toBeVisible();
    await page.getByRole("button", { name: "المنتج اللي بعده" }).click();
    await page.getByRole("button", { name: "سدّ الكاميرا" }).click();

    // The shot itself goes on the product first; the new one waits for a yes.
    await expect(page.getByTestId("pro-card")).toContainText("صورتك الجديدة جاهزة", { timeout: 40_000 });
    const own = await mainPhoto(product.id);
    expect(own).toContain(`gallery/${product.id}/`);
    expect(own).not.toContain("/ai-");
    await page.getByTestId("pro-card").click();
    await page.getByRole("button", { name: "استعمل الجديدة" }).click();
    await expect.poll(() => mainPhoto(product.id)).toContain("/ai-");
});

test("one shot becomes a set: a place in his own words is added, the ticked ones go on the product together", async ({ people }) => {
    const shop = await openShop();
    const product = await photographed(shop, "عطر الياسمين");
    const page = await people.merchantOnPhone(shop.owner);
    await openPhotos(page);

    await page.getByTestId("set-card").getByRole("button", { name: "طقم صور لمنتجك" }).click();
    await page.getByRole("button", { name: product.name }).click();
    await page.getByRole("button", { name: "سوّي الطقم" }).click();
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
    await expect(page.getByTestId("compare-end")).toContainText("صور جديدة على المنتج");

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
    const card = page.getByTestId("pack-card");
    await card.getByRole("button", { name: "اشتري" }).click();
    await page.getByTestId("pack-sheet").getByRole("radio", { name: /^10 صور/ }).click();
    await page.getByTestId("pack-sheet").getByRole("button", { name: /^اشتري بـ/ }).click();
    await expect(card).toContainText("باقيلك 10 صور");
    expect(await walletOf()).toBe(4000);

    await page.getByTestId("set-card").getByRole("button", { name: "طقم صور لمنتجك" }).click();
    await page.getByRole("button", { name: product.name }).click();
    await page.getByRole("button", { name: "سوّي الطقم" }).click();
    await expect(page.locator('[data-testid="set-tile"][data-state="ready"]')).toHaveCount(4, { timeout: 30_000 });
    for (const look of ["نظيفة", "بمكان يناسبه", "من الجانب", "من قريب"]) await page.getByRole("button", { name: `اختار: ${look}` }).click();
    await expect(page.getByText("تنحسب 2 من رصيدك، ويبقالك 8.")).toBeVisible();
    await page.getByRole("button", { name: "استعمل 4 صور" }).click();
    await expect(page.getByTestId("compare-end")).toContainText("صور جديدة على المنتج");
    expect(await walletOf()).toBe(4000);
});
