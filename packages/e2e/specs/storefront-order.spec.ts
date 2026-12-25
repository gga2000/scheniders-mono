import { db, rows, storeUrl } from "../src/backend";
import { cardOf, fillOrder, orderById, ordersOf, stockOf } from "../src/orders";
import { addProduct, openShop, uniquePhone } from "../src/shop";
import { expect, test } from "../src/test";

test("a shopper orders cash on delivery and the shop gets the order", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop, { price: 25_000, stock: 10 });
    const phone = uniquePhone();

    const page = await people.shopper();
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await fillOrder(page, phone);
    // Double press, as shoppers on a slow line do: still one order.
    await page.locator("form").getByRole("button", { name: "ثبّت طلبي" }).dblclick();
    await expect(page).toHaveURL(/\/checkout\/success/);

    const orders = await ordersOf(shop);
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({ status: "new", price: 25_000, delivery_fee: 5_000, customer_name: "علي حسن" });
    expect(orders[0].phone.replace(/\D/g, "").slice(-10)).toBe(phone.slice(-10));
    await expect(page.locator("body")).toContainText(orders[0].order_id);

    const merchant = await people.merchant(shop.owner);
    await merchant.goto("/orders");
    await expect(merchant.getByText("علي حسن")).toBeVisible();
    await expect(merchant.getByRole("button", { name: "جديد", exact: true })).toBeVisible();
    expect((await orderById(orders[0].id)).status).toBe("new");
    expect((await stockOf(product)).stock_quantity).toBe(10);
});

test("the owner's own order is a test, until one press makes it a real one", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop, { price: 25_000, stock: 10 });
    const page = await people.shopper();
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await fillOrder(page, shop.phone);
    await page.getByRole("button", { name: "ثبّت طلبي" }).click();
    await expect(page).toHaveURL(/\/checkout\/success/);

    const [order] = await ordersOf(shop);
    const isTest = async () => (await rows(db.from("orders").select("is_test").eq("id", order.id).single<{ is_test: boolean }>())).is_test;
    expect(await isTest()).toBe(true);
    const merchant = await people.merchant(shop.owner);
    await merchant.goto("/orders");
    const card = cardOf(merchant, order);
    await expect(card.getByText("تجربة من رقمك")).toBeVisible();
    await card.getByRole("button", { name: "لا، هذا طلب حقيقي" }).click();
    await expect(merchant.getByText("صار طلب حقيقي", { exact: true })).toBeVisible();
    await expect(card.getByText("تجربة من رقمك")).toBeHidden();
    expect(await isTest()).toBe(false);
});

test("an order filled in before the page's scripts arrive goes through once they do", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop, { price: 25_000, stock: 10 });
    const page = await people.shopper();
    let arrive = () => {};
    const arrived = new Promise<void>((resolve) => { arrive = resolve; });
    await page.route(/\/_next\/static\/.*\.js/, async (route) => {
        await arrived;
        await route.fallback();
    });

    await page.goto(storeUrl(shop.slug, `/products/${product.id}`), { waitUntil: "commit" });
    // Each step opens the next one by itself, with no script but the one in the page's head.
    await fillOrder(page, uniquePhone());
    await page.getByRole("button", { name: /^الكمية/ }).click();
    await page.getByRole("button", { name: "زيادة الكمية" }).click();
    await page.getByRole("button", { name: "ثبّت طلبي" }).click();
    expect(await ordersOf(shop)).toHaveLength(0);

    arrive();
    await expect(page).toHaveURL(/\/checkout\/success/);
    const orders = await ordersOf(shop);
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({ price: 50_000, customer_name: "علي حسن" });
});

test("a shopper orders two products through the cart", async ({ people }) => {
    const shop = await openShop();
    const first = await addProduct(shop, { name: "عطر الورد", price: 20_000 });
    const second = await addProduct(shop, { name: "عطر العود", price: 35_000 });
    const page = await people.shopper();
    for (const product of [first, second]) {
        await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
        // As soon as the button shows: one press is one piece, whether or not the page's scripts are ready.
        await page.getByRole("button", { name: "أضف للسلة" }).click();
        await expect(page.getByRole("link", { name: product === first ? /\(1\)/ : /\(2\)/ })).toBeVisible();
    }
    await page.goto(storeUrl(shop.slug, "/checkout"));
    await expect(page.locator("body")).toContainText("عطر الورد");
    await expect(page.locator("body")).toContainText("عطر العود");
});

test("on a computer the order summary ends above the footer, in the cart and at checkout", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop);
    const page = await people.visitor();
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await page.getByRole("button", { name: "أضف للسلة" }).click();
    // The press waits for the page's scripts: leaving before it lands leaves the cart empty.
    await expect(page.getByRole("link", { name: /\(1\)/ })).toBeVisible();
    for (const [path, section] of [["/cart", "cart_summary"], ["/checkout", "checkout_order_summary"]]) {
        await page.goto(storeUrl(shop.slug, path));
        const summary = page.locator(`[data-section-type="${section}"]`);
        await expect(summary).toBeVisible();
        const reachIntoFooter = () => summary.evaluate((box) => {
            window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
            const footer = document.querySelector("footer");
            return footer ? box.getBoundingClientRect().bottom - footer.getBoundingClientRect().top : NaN;
        });
        await expect.poll(reachIntoFooter, path).toBeLessThanOrEqual(0);
    }
});

test("the price the shop set is charged, whatever the browser sends", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop, { price: 25_000 });
    const page = await people.shopper();
    let changed = 0;
    await page.route("**/api/checkout/orders", async (route) => {
        const body = route.request().postData();
        if (!body) return route.continue();
        changed += body.split("25000").length - 1;
        await route.continue({ postData: body.replaceAll("25000", "250") });
    });
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await fillOrder(page, uniquePhone());
    await page.locator("form").getByRole("button", { name: "ثبّت طلبي" }).click();
    // Refused, or taken at the shop's price. Never at the browser's.
    await expect.poll(() => changed).toBeGreaterThan(0);
    await expect(page.locator("form").getByRole("button", { name: "ثبّت طلبي" }).or(page.locator("[data-checkout-success]")).first()).toBeVisible();
    expect((await ordersOf(shop)).filter((order) => order.price !== 25_000)).toHaveLength(0);
});
