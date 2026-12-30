import type { Locator, Page } from "@playwright/test";
import { db, PLATFORM_URL, rows } from "../src/backend";
import { cardOf, expectStatus, haveOrder, type OrderRow } from "../src/orders";
import { addProduct, openShop } from "../src/shop";
import { expect, test, type People } from "../src/test";

/** A shop's Orders page with some new orders on it, newest first. */
async function ordersPage(people: People, count: number): Promise<{ page: Page; orders: OrderRow[] }> {
    const shop = await openShop();
    const product = await addProduct(shop, { stock: 50 });
    const orders: OrderRow[] = [];
    for (let i = 0; i < count; i++) orders.unshift(await haveOrder(shop, product, { status: "new" }));
    const page = await people.merchant(shop.owner);
    await page.goto("/orders");
    await expect(cardOf(page, orders[0]!)).toBeVisible();
    return { page, orders };
}

const notices = (page: Page): Locator => page.locator(".toast-card");

test("the menu of a card low on the screen opens where it can be read", async ({ people }) => {
    const { page, orders } = await ordersPage(people, 5);
    const dots = cardOf(page, orders[3]!).getByTitle("إجراءات ثانية");
    // The card's buttons stand on the last line of the screen.
    await dots.evaluate((button) => window.scrollBy({ top: button.getBoundingClientRect().bottom - window.innerHeight + 4, behavior: "instant" }));
    await dots.click();
    const menu = page.getByRole("menu");
    await expect(menu.getByRole("menuitem")).not.toHaveCount(0);
    await expect(menu).toBeInViewport({ ratio: 1 });
});

test("on a small laptop every tool of the toolbar shows, with the side menu folded or open", async ({ people }) => {
    const { page } = await ordersPage(people, 1);
    await page.setViewportSize({ width: 1280, height: 640 });
    const lastTool = page.getByRole("button", { name: "خريطة المحافظات" });
    await expect(lastTool).toBeInViewport({ ratio: 1 });
    await page.locator('[data-guide="nav-toggle"]').click();
    await expect(page.getByRole("button", { name: "طلب جديد" })).toHaveText("");
    await expect(lastTool).toBeInViewport({ ratio: 1 });
});

test("a press anywhere on a card opens its order, except the press that closes a menu", async ({ people }) => {
    const { page, orders } = await ordersPage(people, 1);
    const card = cardOf(page, orders[0]!);
    const window = page.getByRole("dialog");
    const total = (await card.getByText("المبلغ الإجمالي").boundingBox())!;
    const pressTheTotal = () => page.mouse.click(total.x + total.width / 2, total.y + total.height / 2);

    await card.getByTitle("إجراءات ثانية").click();
    await expect(page.getByRole("menu")).toBeVisible();
    await pressTheTotal();
    await expect(page.getByRole("menu")).toHaveCount(0);
    await page.waitForTimeout(500); // twice as long as a press on a text waits for a second one
    await expect(window).toHaveCount(0);

    await pressTheTotal();
    await expect(window).toBeVisible();
});

test("cancelling an order says so once, and its undo brings the order back", async ({ people }) => {
    const { page, orders } = await ordersPage(people, 1);
    const [order] = orders;
    await cardOf(page, order!).getByTitle("إلغاء الطلب").click();
    await page.getByRole("radio", { name: "الزبون لغى" }).click();
    await page.getByRole("button", { name: "تأكيد الإلغاء" }).click();
    await expectStatus(order!.id, "cancelled");
    await expect(notices(page).filter({ hasText: "الزبون لغى" })).toBeVisible();
    await expect(notices(page)).toHaveCount(1);

    await notices(page).getByRole("button", { name: "تراجع" }).click();
    await expectStatus(order!.id, "new");
});

test("a notice never lies over the close button of an open window", async ({ people }) => {
    const { page, orders } = await ordersPage(people, 1);
    await cardOf(page, orders[0]!).getByTitle("تعديل الطلب").click();
    const window = page.getByRole("dialog");
    await window.getByRole("button", { name: "تم الاتصال" }).click();
    await expectStatus(orders[0]!.id, "contacted");
    await expect(notices(page)).toBeVisible();
    // Free to press while the notice is up. The press itself may take a busy machine longer.
    const close = window.getByRole("button", { name: "إغلاق" });
    await close.click({ trial: true, timeout: 2_000 });
    await close.click();
    await expect(window).toBeHidden();
});

test("an order from an abandoned cart keeps the edit and close buttons inside its window", async ({ people }) => {
    const shop = await openShop();
    const order = await haveOrder(shop, await addProduct(shop), { status: "pending_checkout" });
    await rows(db.from("orders").update({ status: "contacted", last_status_changed_by_name: "زهراء عبد الحسين" }).eq("id", order.id).select("id"));
    const page = await people.merchant(shop.owner);
    await page.goto("/orders");
    await cardOf(page, order).getByTitle("تعديل الطلب").click();
    const window = page.getByRole("dialog");
    await expect(window.getByText("استلمها زهراء عبد الحسين")).toBeVisible();
    for (const name of ["تعديل", "إغلاق"]) await expect(window.getByRole("button", { name, exact: true })).toBeInViewport({ ratio: 1 });
});

test("on an iPad held upright the order windows show their whole top row", async ({ people }) => {
    const { page, orders } = await ordersPage(people, 1);
    const window = page.getByRole("dialog");
    await cardOf(page, orders[0]!).getByTitle("تعديل الطلب").click();
    await page.setViewportSize({ width: 820, height: 1180 });
    for (const name of ["السجل", "ناقش", "تعديل", "إغلاق"]) await expect(window.getByRole("button", { name, exact: true })).toBeInViewport({ ratio: 1 });
    await window.getByRole("button", { name: "إغلاق", exact: true }).click();

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: "طلب جديد" }).click();
    await expect(window).toBeVisible();
    await page.setViewportSize({ width: 820, height: 1180 });
    const date = (await window.getByLabel("تاريخ الطلب").boundingBox())!;
    const voice = (await window.getByRole("button", { name: "احجي الطلب" }).boundingBox())!;
    expect(date.x + date.width <= voice.x || date.y >= voice.y + voice.height || voice.y >= date.y + date.height).toBe(true);
});

test("a line that kept no photo shows its product's, on the card and in the order window", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop);
    await rows(db.from("products").update({ image_url: `${PLATFORM_URL}/onboarding/products/perfume.webp` }).eq("id", product.id).select("id"));
    const order = await haveOrder(shop, product, { status: "new" });
    const page = await people.merchant(shop.owner);
    await page.goto("/orders");
    await expect(cardOf(page, order).locator('img[src*="perfume.webp"]')).toBeVisible();
    await cardOf(page, order).getByTitle("تعديل الطلب").click();
    await expect(page.getByRole("dialog").getByRole("button", { name: `كبّر الصورة: ${product.name}` })).toBeVisible();
});
