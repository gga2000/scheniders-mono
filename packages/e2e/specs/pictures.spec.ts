import type { Page } from "@playwright/test";
import { db, storeUrl } from "../src/backend";
import { cardOf, haveOrder } from "../src/orders";
import { CONSOLE_OWNER, addProduct, openPaidShop, openShop, personFor, type Shop } from "../src/shop";
import { steady, still } from "../src/steady";
import { expect, test } from "../src/test";

/** The browser skips drawing the sections further down until they come into view; a full picture needs them all. */
async function drawWholePage(page: Page): Promise<void> {
    await page.addStyleTag({ content: "* { content-visibility: visible !important }" });
    await page.evaluate(async () => {
        const frame = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 60)));
        for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight / 2) {
            scrollTo({ top: y, behavior: "instant" });
            await frame();
        }
        scrollTo({ top: 0, behavior: "instant" });
        await frame();
    });
}

/**
 * A picture of each main page, compared with the one in pictures/. A change of
 * look on purpose is accepted with `accept-pictures` (see README.md).
 */
async function look(page: Page, name: string, shop?: Shop, options: { fullPage?: boolean } = {}): Promise<void> {
    if (options.fullPage) await drawWholePage(page);
    await steady(page, shop);
    // New on every visit: the sign-in code, and the label with its barcode of the day's number.
    // The bell's red number sticks out of its button, so it is covered on its own.
    const bell = page.getByRole("button", { name: /^Notifications/ });
    const mask = [page.getByTestId("computer-sign-in-qr"), page.getByTestId("computer-sign-in-number"), page.locator("iframe"), bell, bell.locator("span")];
    // Soft: one run shows every page that changed, not only the first.
    await expect.soft(page).toHaveScreenshot(`${name}.png`, { mask, ...options });
}

test("merchant app: the daily pages", async ({ people }) => {
    test.setTimeout(120_000);
    const shop = await openPaidShop(10_000);
    const perfume = await addProduct(shop, { name: "عطر الورد", price: 25_000, stock: 50 });
    const oud = await addProduct(shop, { name: "عود ملكي", price: 40_000, stock: 3 });
    await haveOrder(shop, perfume, { status: "delivered", customer: "حسين كاظم" });
    await haveOrder(shop, oud, { status: "in_transit", customer: "مريم صالح" });
    const confirmed = await haveOrder(shop, perfume, { status: "confirmed", quantity: 2, customer: "نور علي" });
    await haveOrder(shop, oud, { status: "new", customer: "علي حسن" });

    // Live does this every few minutes; the customers page reads its result.
    const refreshed = await db.rpc("e2e_refresh_customers");
    expect(refreshed.error).toBeNull();

    const page = await still(people.merchant(shop.owner));
    await page.goto("/orders");
    await expect(cardOf(page, confirmed)).toBeVisible();
    await look(page, "orders", shop);

    // Found by name: the order numbers on the page were just written over.
    await page.locator("div.group").getByText("نور علي").first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await look(page, "order-window", shop);

    for (const [name, path, landmark] of [
        ["shipping-desk", "/printing", "نور علي"],
        ["products", "/products", "عطر الورد"],
        ["customers", "/customers", "نور علي"],
        ["returns", "/returns", "المرتجعات"],
        ["finances", "/finances", "المالية"],
        ["settings", "/settings", "الإعدادات"],
    ] as const) {
        await page.goto(path);
        await expect(page.getByText(landmark).filter({ visible: true }).first()).toBeVisible();
        await look(page, name, shop);
    }
});

test("merchant app: the doors", async ({ people }) => {
    const page = await still(people.visitor());
    await page.goto("/login");
    await expect(page.locator("input[type=password]")).toBeVisible();
    // The sign-in code is asked from the server after the page shows.
    await expect(page.getByTestId("computer-sign-in-qr").filter({ visible: true })).toBeVisible();
    await look(page, "login");
    await page.goto("/signup");
    await expect(page.locator("form")).toBeVisible();
    await look(page, "signup");
});

test("the shopper's store on a phone", async ({ people }) => {
    const shop = await openShop("عطور دجلة");
    const product = await addProduct(shop, { name: "عطر الورد", price: 25_000, stock: 50 });
    const page = await still(people.shopper());
    await page.goto(storeUrl(shop.slug));
    await expect(page.getByText(product.name).first()).toBeVisible();
    await look(page, "store-home", shop, { fullPage: true });
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await expect(page.getByText(product.name).first()).toBeVisible();
    await look(page, "store-product", shop, { fullPage: true });
});

test("staff console", async ({ people }) => {
    const shop = await openPaidShop(10_000);
    const page = await still(people.staff(await personFor(CONSOLE_OWNER)));
    await page.goto(`/merchants/${shop.id}`);
    await expect(page.getByText("Add money").first()).toBeVisible();
    await look(page, "console-merchant", shop);
});
