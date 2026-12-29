import type { Page } from "@playwright/test";
import { db, rows, storeUrl } from "../src/backend";
import { addProduct, changeStore, openShop, type Shop } from "../src/shop";
import { expect, test } from "../src/test";

const BOXES = { id: "t1_boxes", name: "علبة", headline: "افتح العلبة" };
/** What every sign-up's store says over its front page. */
const SIGNUP_HEADLINE = "يا هلا ومرحبا!";

/** Its merchant opened it once: from then on customers see what is on it. */
const publish = (shop: Shop) => changeStore(shop, (saved) => ({ ...saved, template: { direction_id: "scheniders_original", version: 1 } }));
const lookOf = async (shop: Shop) => {
    const { store_config_v2 }: { store_config_v2: { template: { direction_id: string } } } = await rows(db.from("tenants").select("store_config_v2").eq("id", shop.id).single());
    return store_config_v2.template.direction_id;
};
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const openLook = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^افتح متجر ${name}`) }).click();

test("a look is walked around in as a preview shop, tried on, given to the shop, and taken back", async ({ people }) => {
    const shop = await openShop("عطور دجلة");
    await publish(shop);
    const product = await addProduct(shop, { name: "عطر ورد الجوري", price: 34_000 });
    const page = await people.merchant(shop.owner);
    await page.goto("/store");
    await page.getByRole("link", { name: "شكل المتجر", exact: true }).click();

    // The look's own shop, walked into by its own links. Closing it leads to the wall, however far they walked.
    await openLook(page, BOXES.name);
    const demo = page.frameLocator(`iframe[title="متجر للعرض، شكل ${BOXES.name}"]`);
    await expect(demo.getByRole("heading", { name: BOXES.headline })).toBeVisible();
    await demo.getByRole("link", { name: "شوف القطعة" }).first().click();
    await expect(page.getByRole("button", { name: "المنتج", exact: true })).toHaveAttribute("aria-pressed", "true");
    await press(page, "كل الأشكال");
    await expect(page.getByRole("dialog")).toBeHidden();

    // Their own shop in the look: only they see it.
    await openLook(page, BOXES.name);
    await press(page, "جرّبه على متجري");
    const mine = page.frameLocator(`iframe[title="متجرك بشكل ${BOXES.name}"]`);
    await expect(mine.getByRole("heading", { name: BOXES.headline })).toBeVisible();
    await expect(mine.getByText(product.name).first()).toBeVisible();
    expect(await lookOf(shop)).toBe("scheniders_original");
    const stranger = await people.shopper();
    await stranger.goto(storeUrl(`try-${shop.slug}`));
    await expect(stranger.getByRole("heading", { name: SIGNUP_HEADLINE })).toBeVisible();

    // Given to the shop: a customer finds the same product in it, at the same price.
    await press(page, "خليه شكل متجري");
    await expect(page.getByText("صار شكل متجرك")).toBeVisible();
    expect(await lookOf(shop)).toBe(BOXES.id);
    const opened = await page.getByRole("dialog").getByRole("link", { name: "شوف متجري" }).getAttribute("href");
    const customer = await people.shopper();
    await customer.goto(opened ?? "");
    await expect(customer.getByRole("heading", { name: BOXES.headline })).toBeVisible();
    await expect(customer.getByText(product.name).first()).toBeVisible();
    await expect(customer.getByText("34,000").first()).toBeVisible();

    // And back, from the wall.
    await press(page, "كل الأشكال");
    await press(page, "ارجعله");
    await expect(page.getByText("رجع شكلك القديم", { exact: true })).toBeVisible();
    expect(await lookOf(shop)).toBe("scheniders_original");
    await expect(page.frameLocator('iframe[title="متجرك على الموبايل"]').getByRole("heading", { name: SIGNUP_HEADLINE })).toBeVisible();
});

test("a shop that is not open yet gets its look in the editor, and its customers with the first publish", async ({ people }) => {
    const shop = await openShop("عطور دجلة");
    const page = await people.merchant(shop.owner);
    await page.goto("/store/looks");
    await openLook(page, BOXES.name);
    await press(page, "جرّبه على متجري");
    await press(page, "خليه شكل متجري");
    await expect(page.getByText("الشكل صار بالمحرر")).toBeVisible();
    // Nothing is on the shop yet.
    expect(await lookOf(shop)).not.toBe(BOXES.id);

    await page.getByRole("link", { name: "كمّل بالمحرر" }).click();
    await expect(page.frameLocator('iframe[title="Storefront preview"]').getByRole("heading", { name: BOXES.headline })).toBeVisible();
    await press(page, "نشر");
    await press(page, "انشر متجري");
    await expect.poll(() => lookOf(shop)).toBe(BOXES.id);
    await page.goto("/store/looks");
    await expect(page.getByRole("button", { name: new RegExp(`^افتح متجر ${BOXES.name}.*شكلك هسه$`) })).toBeVisible();
});
