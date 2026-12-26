import type { Page } from "@playwright/test";
import { db, rows, storeUrl } from "../src/backend";
import { haveCodes, haveCreatorCode, haveOffer, savedByOffers } from "../src/offers";
import { ordersOf, type OrderRow } from "../src/orders";
import { addProduct, openShop, uniquePhone, type Product, type Shop } from "../src/shop";
import { expect, test, type } from "../src/test";

const DAY = 86_400_000;

async function fillCart(page: Page, shop: Shop, product: Product, pieces = 1): Promise<void> {
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await page.getByRole("button", { name: "أضف للسلة" }).click();
    await expect(page.getByRole("link", { name: /\(1\)/ })).toBeVisible();
    await page.goto(storeUrl(shop.slug, "/cart"));
    for (let piece = 2; piece <= pieces; piece++) await page.getByRole("button", { name: "زيادة الكمية" }).click();
    await expect(page.getByRole("link", { name: new RegExp(`\\(${pieces}\\)`) })).toBeVisible();
}

async function typeCode(page: Page, code: string, answer = "انطبق الكود"): Promise<void> {
    await type(page.getByLabel("عندك كود خصم؟"), code);
    await page.getByRole("button", { name: "طبّق" }).click();
    await expect(page.getByText(answer)).toBeVisible();
}

/** The form's own order button. The bar at the bottom of a phone has one too. */
const orderButton = (page: Page) => page.locator("form").getByRole("button", { name: /ثبّت طلبي/ });

/** Fills the checkout form; `total` is what its button must say the shopper pays, delivery included. */
async function checkOut(page: Page, shop: Shop, phone: string, total: string): Promise<void> {
    await page.goto(storeUrl(shop.slug, "/checkout"));
    await type(page.getByLabel("الاسم الكامل"), "علي حسن");
    await type(page.getByLabel(/رقم الموبايل/), phone);
    await page.getByLabel("المحافظة").selectOption("بغداد");
    await type(page.getByLabel("المنطقة"), "المنصور");
    await type(page.getByLabel("العنوان بالتفصيل"), "شارع 14 رمضان");
    const order = orderButton(page);
    await expect(order).toContainText(total);
    // The bar that follows the shopper says the same sum.
    await expect(page.locator("[data-order-bar]")).toContainText(total);
    await order.click();
}

async function onlyOrder(page: Page, shop: Shop): Promise<OrderRow> {
    await expect(page).toHaveURL(/\/checkout\/success/);
    const orders = await ordersOf(shop);
    expect(orders).toHaveLength(1);
    return orders[0];
}

test("an offer made in the builder is the price the shopper sees and pays", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop, { price: 25_000 });

    const merchant = await people.merchant(shop.owner);
    await merchant.goto("/offers/builder");
    await merchant.getByTestId("ob-reward-percent").click();
    // What they get, on what, the condition, when, how they get it: the whole store, no condition, no end, by itself.
    for (const step of ["reward", "scope", "cond", "when", "how"]) {
        await expect(merchant.getByTestId(`ob-step-${step}`)).toBeVisible();
        await merchant.getByTestId("ob-next").click();
    }
    await merchant.getByTestId("ob-save").click();
    await expect(merchant.getByTestId("ob-card")).toHaveCount(1);

    const page = await people.shopper();
    await fillCart(page, shop, product);
    await expect(page.locator("body")).toContainText("22,500");
    await checkOut(page, shop, uniquePhone(), "27,500");
    const order = await onlyOrder(page, shop);
    expect(order).toMatchObject({ price: 22_500, delivery_fee: 5_000 });
    expect(await savedByOffers(order)).toEqual([{ kind: "price", saved_iqd: 2_500 }]);
});

test("an offer below cost asks the merchant first", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop, { price: 25_000 });
    await rows(db.from("products").update({ cost: 24_000 }).eq("id", product.id).select("id"));
    const offers = () => rows(db.from("offers").select("is_active, loss_confirmed_at").eq("tenant_id", shop.id));

    const merchant = await people.merchant(shop.owner);
    await merchant.goto("/offers/builder");
    await merchant.getByTestId("ob-reward-percent").click();
    for (let step = 0; step < 5; step++) await merchant.getByTestId("ob-next").click();
    await merchant.getByTestId("ob-save").click();
    await expect(merchant.getByTestId("offers-loss-dialog")).toBeVisible();
    expect(await offers()).toEqual([]);

    await merchant.getByTestId("offers-loss-confirm").click();
    await expect(merchant.getByTestId("ob-card")).toHaveCount(1);
    expect(await offers()).toEqual([{ is_active: true, loss_confirmed_at: expect.any(String) }]);
});

test("a discount from 50,000 comes off at 50,000 and not before", async ({ people }) => {
    for (const { pieces, total, saved } of [
        { pieces: 1, total: "30,000", saved: { price: 25_000, discount_amount: 0 } },
        { pieces: 2, total: "50,000", saved: { price: 45_000, discount_amount: 5_000 } },
    ]) {
        const shop = await openShop();
        const product = await addProduct(shop, { price: 25_000 });
        await haveOffer(shop, { reward_kind: "percent", reward_value: 10, min_subtotal_iqd: 50_000 });
        const page = await people.shopper();
        await fillCart(page, shop, product, pieces);
        await checkOut(page, shop, uniquePhone(), total);
        expect(await onlyOrder(page, shop)).toMatchObject({ ...saved, delivery_fee: 5_000 });
    }
});

test("free delivery on one product leaves the others' fee alone", async ({ people }) => {
    const shop = await openShop();
    const free = await addProduct(shop, { name: "عطر الورد", price: 25_000 });
    const other = await addProduct(shop, { name: "عطر العود", price: 40_000 });
    await haveOffer(shop, { reward_kind: "free_delivery", product_ids: [free.id] });

    const page = await people.shopper();
    await fillCart(page, shop, free);
    await checkOut(page, shop, uniquePhone(), "25,000");
    const order = await onlyOrder(page, shop);
    expect(order).toMatchObject({ price: 25_000, delivery_fee: 0 });
    expect(await savedByOffers(order)).toEqual([{ kind: "delivery", saved_iqd: 5_000 }]);

    const second = await people.shopper();
    await fillCart(second, shop, other);
    await checkOut(second, shop, uniquePhone(), "45,000");
    await expect(second).toHaveURL(/\/checkout\/success/);
    expect((await ordersOf(shop))[1]).toMatchObject({ price: 40_000, delivery_fee: 5_000 });
});

test("offers that ended, start later, are off or belong to another shop change nothing", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop, { price: 25_000 });
    const half = { reward_kind: "percent", reward_value: 50 } as const;
    await haveOffer(shop, { ...half, starts_at: new Date(Date.now() - 2 * DAY).toISOString(), ends_at: new Date(Date.now() - DAY).toISOString() });
    await haveOffer(shop, { ...half, starts_at: new Date(Date.now() + DAY).toISOString() });
    await haveOffer(shop, { ...half, is_active: false });
    const neighbour = await openShop();
    await haveOffer(neighbour, half);

    const page = await people.shopper();
    await fillCart(page, shop, product);
    await checkOut(page, shop, uniquePhone(), "30,000");
    const order = await onlyOrder(page, shop);
    expect(order).toMatchObject({ price: 25_000, delivery_fee: 5_000, discount_amount: 0 });
    expect(await savedByOffers(order)).toEqual([]);

    // Nor can a shop reach into its neighbour's offers.
    expect(await rows(shop.owner.api.from("offers").update({ is_active: false }).eq("tenant_id", neighbour.id).select("id"))).toEqual([]);
    const planted = await shop.owner.api.from("offers").insert({ tenant_id: neighbour.id, scope_kind: "store", ...half });
    expect(planted.error).not.toBeNull();
});

test("a discount code takes its amount off, once per phone", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop, { price: 25_000 });
    const second = await addProduct(shop, { name: "عطر العود", price: 40_000 });
    await haveCodes(shop, [{ code: "SAVE10", kind: "percent", value: 10 }]);
    const phone = uniquePhone();

    const page = await people.shopper();
    await fillCart(page, shop, product);
    await typeCode(page, "save10");
    await checkOut(page, shop, phone, "27,500");
    expect(await onlyOrder(page, shop)).toMatchObject({ price: 22_500, discount_amount: 2_500, delivery_fee: 5_000 });

    const again = await people.shopper();
    await fillCart(again, shop, second);
    await typeCode(again, "SAVE10");
    await checkOut(again, shop, phone, "41,000");
    await expect(again.getByText(/هذا الكود انستعمل قبل بهذا الرقم/)).toBeVisible();
    expect(await ordersOf(shop)).toHaveLength(1);
    // Without the code the same shopper can still order, at the full price.
    await expect(orderButton(again)).toContainText("45,000");
});

test("a creator's link opens its offer once per phone, and the order is marked for the creator", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop, { price: 25_000 });
    const offer = await haveOffer(shop, { reward_kind: "percent", reward_value: 10, access: "key" });
    await haveCreatorCode(shop, "sara10", offer, 2_000);
    const phone = uniquePhone();

    // Without the code the offer does not exist.
    const plain = await people.shopper();
    await fillCart(plain, shop, product);
    await checkOut(plain, shop, uniquePhone(), "30,000");
    await expect(plain).toHaveURL(/\/checkout\/success/);

    const page = await people.shopper();
    await page.goto(storeUrl(shop.slug, "/o/SARA10"));
    await fillCart(page, shop, product);
    await checkOut(page, shop, phone, "27,500");
    await expect(page).toHaveURL(/\/checkout\/success/);
    const marked = (await ordersOf(shop))[1];
    expect(marked).toMatchObject({ price: 22_500, delivery_fee: 5_000 });
    expect(await savedByOffers(marked)).toEqual([{ kind: "basket", saved_iqd: 2_500 }]);
    const marks = await rows(db.from("coupon_redemptions").select("saved_iqd, commission_kind, commission_value, own_order").eq("order_id", marked.id));
    expect(marks).toEqual([{ saved_iqd: 2_500, commission_kind: "fixed", commission_value: 2_000, own_order: false }]);

    // The same phone again: refused, told why, and the button shows the full price.
    const again = await people.shopper();
    await again.goto(storeUrl(shop.slug, "/o/sara10"));
    await fillCart(again, shop, await addProduct(shop, { name: "عطر العود", price: 40_000 }));
    await checkOut(again, shop, phone, "41,000");
    await expect(again.getByText(/هذا الكود انستعمل قبل بهذا الرقم/)).toBeVisible();
    await expect(orderButton(again)).toContainText("45,000");
    expect(await ordersOf(shop)).toHaveLength(2);
});

test("a code with one use left goes to one shopper", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop, { price: 25_000 });
    await haveCodes(shop, [{ code: "FIRST", kind: "fixed", value: 5_000, max_uses: 1 }]);
    const shoppers = await Promise.all([people.shopper(), people.shopper()]);
    for (const page of shoppers) {
        await fillCart(page, shop, product);
        await typeCode(page, "FIRST");
    }
    await Promise.all(shoppers.map((page) => checkOut(page, shop, uniquePhone(), "25,000")));
    await expect.poll(async () => (await Promise.all(shoppers.map((page) => page.getByText(/خلصت مرات استعمال هذا الكود/).count()))).reduce((all, one) => all + one)).toBe(1);
    const orders = await ordersOf(shop);
    expect(orders.map((order) => order.discount_amount)).toEqual([5_000]);
});

test("wrong and ended codes are refused in the cart, and one for a bigger basket waits for it", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop, { price: 25_000 });
    await haveCodes(shop, [
        { code: "OLD", kind: "percent", value: 50, ends_iso: new Date(Date.now() - DAY).toISOString() },
        { code: "BIG", kind: "percent", value: 50, min_subtotal_iqd: 50_000 },
    ]);
    const page = await people.shopper();
    await fillCart(page, shop, product);
    for (const code of ["NOPE", "OLD"]) {
        await typeCode(page, code, "الكود مو صحيح");
    }
    await typeCode(page, "BIG", "يشتغل من 50,000 د.ع وفوق");
    const bill = page.locator("[data-receipt-soft]");
    await expect(bill).toContainText("30,000");
    await page.getByRole("button", { name: "زيادة الكمية" }).click();
    await expect(bill).toContainText("خصم الكود−25,000 د.ع");
    await page.getByRole("button", { name: "تقليل الكمية" }).click();
    await expect(bill).not.toContainText("خصم الكود");
    await checkOut(page, shop, uniquePhone(), "30,000");
    expect(await onlyOrder(page, shop)).toMatchObject({ price: 25_000, discount_amount: 0 });
});
