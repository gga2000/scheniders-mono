import type { Page } from "@playwright/test";
import { db, rows } from "../src/backend";
import { cameraLookingAt } from "../src/fake-camera";
import { addProduct, openShop } from "../src/shop";
import { expect, test } from "../src/test";

const CODE = "6291106480016";

test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH, args: cameraLookingAt(CODE) } });

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const gallery = (...names: string[]) => names.map((name) => ({ name, mimeType: "image/png", buffer: PNG }));

interface Photos { image_url: string | null; barcode: string | null; product_images: { image_url: string; display_order: number }[] }
const photosOf = (productId: string): Promise<Photos> =>
    rows(db.from("products").select("image_url, barcode, product_images(image_url, display_order)").eq("id", productId).single());

async function openPhotos(page: Page): Promise<void> {
    await page.goto("/products/photos");
    // A phone's first visit says the shop is ready before it opens the app.
    await page.getByRole("button", { name: "افتح التطبيق" }).click();
}

const shoot = (page: Page) => page.getByRole("button", { name: "صوّر", exact: true }).click();

test("a new box is matched to its product once, photographed, and known the next time", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop, { name: "عطر العود" });
    await addProduct(shop, { name: "عطر المسك" });
    const page = await people.merchantOnPhone(shop.owner);

    await openPhotos(page);
    await expect(page.getByText("0 من 2 بيها صورة")).toBeVisible();
    await page.getByRole("button", { name: "ابدأ الجولة على الرف" }).click();

    await expect(page.getByText("هذا الباركود مو محفوظ عندك")).toBeVisible();
    await page.getByRole("button", { name: /عطر العود/ }).click();
    await expect(page.getByText("انحفظ الباركود، هسه صوّره")).toBeVisible();
    await shoot(page);
    await expect(page.getByRole("button", { name: "شيل الصورة 1" })).toBeVisible();
    await shoot(page);
    await page.getByRole("button", { name: "شيل الصورة 2" }).click();
    expect((await photosOf(product.id)).image_url).toBeNull();

    // Next: the photo goes, and the box still in front of the camera does not open its product again.
    await page.getByRole("button", { name: "المنتج اللي بعده" }).click();
    await expect.poll(() => photosOf(product.id)).toMatchObject({ barcode: CODE, image_url: expect.stringContaining(`gallery/${product.id}/`), product_images: [] });
    await expect(page.getByText("وجّه الكاميرا على باركود العلبة")).toBeVisible();
    await page.getByRole("button", { name: "سدّ الكاميرا" }).click();
    await expect(page.getByText("1 من 2 بيها صورة")).toBeVisible();
    const { image_url } = await photosOf(product.id);
    const picture = await fetch(image_url ?? "");
    expect(picture.headers.get("content-type")).toBe("image/jpeg");

    // The next walk knows the box by its code.
    await page.getByRole("button", { name: "ابدأ الجولة على الرف" }).click();
    await expect(page.getByText("انعرف من الباركود، هسه صوّره")).toBeVisible();
});

test("gallery photos wait on the phone without internet and go when it is back", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop);
    const page = await people.merchantOnPhone(shop.owner);
    await openPhotos(page);
    await expect(page.getByText("0 من 1 بيها صورة")).toBeVisible();

    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "من الاستوديو" }).first().click();
    await (await chooser).setFiles(gallery("a.png", "b.png", "c.png"));
    await page.getByRole("button", { name: /عطر الاختبار/ }).click();
    await page.context().setOffline(true);
    await page.getByRole("button", { name: "ضيف 3 صور" }).click();
    await expect(page.getByText(/الصور محفوظة بموبايلك/)).toBeInViewport();
    expect((await photosOf(product.id)).image_url).toBeNull();

    // Back online with the page opened fresh: the photos were kept, and they go by themselves from any page.
    await page.context().setOffline(false);
    await page.goto("/products");
    await expect.poll(async () => (await photosOf(product.id)).product_images.length, { timeout: 40_000 }).toBe(2);
    const saved = await photosOf(product.id);
    expect(new Set([saved.image_url, ...saved.product_images.map((p) => p.image_url)]).size).toBe(3);
});
