import type { Page } from "@playwright/test";
import { db, rows, storeUrl } from "../src/backend";
import { expectStatus, fillOrder, HOME, ordersOf } from "../src/orders";
import { addProduct, openShop, uniquePhone, type Product, type Shop } from "../src/shop";
import { expect, test, type } from "../src/test";

const addressOf = async (id: string): Promise<string> => {
    const saved: { address_details: string } = await rows(db.from("orders").select("address_details").eq("id", id).single());
    return saved.address_details;
};

/** The pieces of an order, as the shop will pack them. */
const piecesOf = async (id: string): Promise<{ product_id: string; quantity: number }[]> => {
    const saved: { items: { product_id: string; quantity: number }[] } = await rows(db.from("orders").select("items").eq("id", id).single());
    return saved.items.map(({ product_id, quantity }) => ({ product_id, quantity }));
};

async function addToCart(page: Page, shop: Shop, product: Product): Promise<void> {
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await page.getByRole("button", { name: "أضف للسلة" }).click();
}

test("the team builds a basket, the customer writes the address and orders it", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop, { name: "عطر العود", price: 25_000 });
    const phone = uniquePhone();

    const merchant = await people.merchant(shop.owner);
    await merchant.goto("/orders");
    await merchant.getByRole("button", { name: "طلب جديد" }).first().click();
    const window = merchant.locator("[data-create-order-window]");
    await window.getByRole("button", { name: "اضغط حتى تضيف منتج" }).click();
    await merchant.getByText("عطر العود").first().click();
    await merchant.getByRole("button", { name: "إضافة (1)" }).click();
    await type(window.getByPlaceholder("أحمد محمد"), "زينب علي");
    await type(window.getByPlaceholder("07XX XXX XXXX"), phone);
    const saving = merchant.waitForResponse((answer) => answer.url().includes("/api/orders/basket-links") && answer.request().method() === "POST");
    await window.getByRole("button", { name: "دزها سلة للزبون" }).click();
    expect((await saving).ok()).toBe(true);
    await expect(merchant.locator("[data-sent-basket]")).toBeVisible();
    const basket: { code: string } = await rows(db.from("basket_links").select("code").eq("tenant_id", shop.id).single());

    // Whoever holds the link sees the pieces, never who they are for.
    const customer = await people.shopper();
    await customer.goto(storeUrl(shop.slug, `/b/${basket.code}`));
    await expect(customer.getByText("سلتك جاهزة")).toBeVisible();
    await expect(customer.getByText("عطر العود").first()).toBeVisible();
    expect(await customer.content()).not.toContain("زينب");
    expect(await customer.content()).not.toContain(phone.slice(-9));

    await type(customer.getByLabel("عنوانك"), HOME);
    await customer.getByRole("button", { name: /^اطلبها/ }).click();
    await expect(customer).toHaveURL(/\/checkout\/success/);

    // They agreed in the chat and pressed: the shop has nothing left to confirm.
    const [order] = await ordersOf(shop);
    expect(order).toMatchObject({ status: "confirmed", price: 25_000, customer_name: "زينب علي" });
    expect(order.phone.replace(/\D/g, "").slice(-10)).toBe(phone.slice(-10));
    expect(await addressOf(order.id)).toBe(HOME);

    // The link is used up: it does not order twice.
    const other = await people.shopper();
    await other.goto(storeUrl(shop.slug, `/b/${basket.code}`));
    await expect(other.getByText("هاي السلة انطلبت")).toBeVisible();
    expect(await ordersOf(shop)).toHaveLength(1);
});

test("three phones fill one basket and one of them orders it all", async ({ people }) => {
    const shop = await openShop();
    const oud = await addProduct(shop, { name: "عطر العود", price: 25_000 });
    const rose = await addProduct(shop, { name: "عطر الورد", price: 20_000 });

    const ali = await people.shopper();
    await addToCart(ali, shop, oud);
    await expect(ali.getByRole("link", { name: /\(1\)/ })).toBeVisible();
    await ali.goto(storeUrl(shop.slug, "/cart"));
    await ali.getByRole("button", { name: "سوّيها سلة وحدة" }).click();
    await type(ali.getByLabel("اسمك"), "علي");
    await ali.getByRole("button", { name: "سوّيها سلة وحدة" }).click();
    await expect(ali).toHaveURL(/\/g\//);
    const link = ali.url();

    for (const name of ["زينب", "نور"]) {
        const friend = await people.shopper();
        await friend.goto(link);
        await type(friend.locator("[name=name]"), name);
        await friend.getByRole("button", { name: "ضيف اللي تريده" }).click();
        await expect(friend).not.toHaveURL(/\/g\//);
        await friend.goto(storeUrl(shop.slug, `/products/${rose.id}`));
        await friend.getByRole("button", { name: "ضيفها للسلة" }).click();
        // The press waits for the page's scripts: leaving before it lands leaves the cart empty.
        await expect(friend.getByRole("link", { name: /\(1\)/ })).toBeVisible();
        await expect.poll(async () => (await friend.goto(link)) && (await friend.getByText("عطر الورد").count())).toBeGreaterThan(0);
    }

    // The last piece may still be on its way to the store: the order is for the total Ali saw.
    await expect(async () => {
        await ali.reload();
        await expect(ali.getByText("70,000").first()).toBeVisible({ timeout: 2_000 });
    }).toPass();
    await expect(ali.getByText("زينب").first()).toBeVisible();
    await expect(ali.getByText("نور").first()).toBeVisible();
    await ali.getByRole("button", { name: "اطلبها كلها سوا" }).click();
    const sheet = ali.getByRole("dialog");
    await type(sheet.locator("[name=phone]"), uniquePhone());
    await type(sheet.getByLabel("عنوانك"), HOME);
    await sheet.locator("button[type=submit]").click();
    await expect(ali).toHaveURL(/\/checkout\/success/);

    const orders = await ordersOf(shop);
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({ status: "new", price: 65_000, delivery_fee: 5_000 });
    const pieces = await piecesOf(orders[0].id);
    expect(pieces.filter((p) => p.product_id === rose.id).reduce((sum, p) => sum + p.quantity, 0)).toBe(2);
    expect(pieces.filter((p) => p.product_id === oud.id).reduce((sum, p) => sum + p.quantity, 0)).toBe(1);
});

test("a shopper whose order arrived orders the same again, or has the phone forget them", async ({ people }) => {
    const shop = await openShop();
    const other = await addProduct(shop, { name: "عطر الورد", price: 20_000 });
    const product = await addProduct(shop, { name: "عطر العود", price: 25_000 });
    const page = await people.shopper();
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await fillOrder(page, uniquePhone());
    await page.getByRole("button", { name: "ثبّت طلبي" }).click();
    await expect(page).toHaveURL(/\/checkout\/success/);
    const [first] = await ordersOf(shop);

    // Still on its way: home says nothing yet.
    await page.goto(storeUrl(shop.slug));
    await expect(page.getByText(other.name).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "نفس الطلب مرة ثانية" })).toHaveCount(0);

    // Last week's order. Minutes after the first, the same order is held as a second press.
    const lastWeek = new Date(Date.now() - 7 * 86_400_000).toISOString();
    await rows(db.from("orders").update({ status: "delivered", created_at: lastWeek }).eq("id", first.id).select("id"));
    // The price moved since: today's is what they pay, and see.
    await rows(db.from("products").update({ price: 27_000 }).eq("id", product.id).select("id"));
    await expect(async () => {
        await page.goto(storeUrl(shop.slug));
        await page.getByRole("button", { name: "نفس الطلب مرة ثانية" }).click({ timeout: 3_000 });
    }).toPass();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toContainText("27,000");
    await expect(sheet).toContainText(HOME);
    await sheet.locator("button[type=submit]").click();
    await expect(page).toHaveURL(/\/checkout\/success/);
    const orders = await ordersOf(shop);
    expect(orders).toHaveLength(2);
    expect(orders[1]).toMatchObject({ status: "new", price: 27_000, customer_name: first.customer_name, phone: first.phone });
    expect(await addressOf(orders[1].id)).toBe(HOME);

    // Somebody else's phone: one tap and nothing of the last buyer is left on it.
    await rows(db.from("orders").update({ status: "delivered" }).eq("id", orders[1].id).select("id"));
    await expectStatus(orders[1].id, "delivered");
    await page.goto(storeUrl(shop.slug));
    await page.getByRole("button", { name: "نفس الطلب مرة ثانية" }).click();
    await sheet.getByRole("button", { name: "انسى معلوماتي من هذا الموبايل" }).click();
    await expect(page.getByText("نسينا معلوماتك من هذا الموبايل.")).toBeVisible();
    await page.goto(storeUrl(shop.slug));
    await expect(page.getByText(other.name).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "نفس الطلب مرة ثانية" })).toHaveCount(0);
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    expect(await page.content()).not.toContain(first.customer_name);
});
