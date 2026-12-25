import { db, rows, storeUrl } from "../src/backend";
import { fillOrder, haveOrder, ordersOf, stockOf } from "../src/orders";
import { addProduct, openShop, uniquePhone, type Product } from "../src/shop";
import { expect, test, type } from "../src/test";

test("a product typed in by hand is on sale in the store, and a new price reaches the next shopper", async ({ people }) => {
    const shop = await openShop();
    const page = await people.merchant(shop.owner);
    await page.goto("/products/new");
    await type(page.getByRole("textbox", { name: "اسم المنتج" }), "مسك أبيض");
    await type(page.getByRole("textbox", { name: "سعر البيع" }), "18500");
    await type(page.getByRole("spinbutton", { name: "الكمية بالمخزون" }), "7");
    await page.getByRole("button", { name: "ضيف المنتج", exact: true }).click();

    const saved = () => rows(db.from("products").select("id, name, price, stock_quantity, is_visible, is_archived").eq("tenant_id", shop.id));
    await expect.poll(saved).toMatchObject([{ name: "مسك أبيض", price: 18_500, stock_quantity: 7, is_visible: true, is_archived: false }]);
    const [{ id }] = await saved();

    const shopper = await people.shopper();
    await shopper.goto(storeUrl(shop.slug, `/products/${id}`));
    await expect(shopper.getByRole("heading", { name: "مسك أبيض", level: 1 })).toBeVisible();
    await expect(shopper.locator("body")).toContainText("18,500");

    await page.goto(`/products/${id}/edit`);
    await type(page.getByRole("textbox", { name: "سعر البيع" }), "21000");
    await page.getByRole("button", { name: "احفظ", exact: true }).click();
    await expect.poll(async () => (await saved())[0].price).toBe(21_000);
    await fillOrder(shopper, uniquePhone());
    await shopper.getByRole("button", { name: "ثبّت طلبي" }).click();
    // Their page still shows the old price: they are told, not charged more in silence.
    await expect(shopper.locator("body")).toContainText("21,000");
    expect(await ordersOf(shop)).toHaveLength(0);
});

test("each size has its own price and stock", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop, { name: "عباية", price: 30_000, stock: 0 });
    await sizes(product, shop.id);
    const page = await people.shopper();
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await fillOrder(page, uniquePhone());
    await page.getByRole("button", { name: "كبير" }).click();
    await page.getByRole("button", { name: "ثبّت طلبي" }).click();
    await expect(page).toHaveURL(/\/checkout\/success/);
    const [order] = await ordersOf(shop);
    expect(order.price).toBe(35_000);
    await rows(db.from("orders").update({ status: "confirmed" }).eq("id", order.id).select("id"));
    expect(await reserved(product)).toEqual({ "صغير": 0, "كبير": 1 });
});

async function sizes(product: Product, tenant: string): Promise<void> {
    await rows(db.from("product_variants").insert([
        { tenant_id: tenant, product_id: product.id, name: "صغير", option_values: { المقاس: "صغير" }, price: 30_000, stock_quantity: 4 },
        { tenant_id: tenant, product_id: product.id, name: "كبير", option_values: { المقاس: "كبير" }, price: 35_000, stock_quantity: 4 },
    ]).select("id"));
}
async function reserved(product: Product): Promise<Record<string, number>> {
    const all: { name: string; reserved_quantity: number }[] = await rows(db.from("product_variants").select("name, reserved_quantity").eq("product_id", product.id));
    return Object.fromEntries(all.map((one) => [one.name, one.reserved_quantity]));
}

test("a product switched to sold out cannot be bought, not even from a page opened before", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop);
    const page = await people.shopper();
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await fillOrder(page, uniquePhone());
    await rows(db.from("products").update({ storefront_sold_out: true }).eq("id", product.id).select("id"));
    await page.getByRole("button", { name: "ثبّت طلبي" }).click();
    await expect(page.locator("main")).toContainText("هذا المنتج مو متوفر هسه.");
    expect(await ordersOf(shop)).toHaveLength(0);
});

test("a shop put on hold takes no new order, from its store or from its owner", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop);
    const page = await people.shopper();
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await fillOrder(page, uniquePhone());
    await rows(db.from("tenants").update({ status: "suspended" }).eq("id", shop.id).select("id"));
    await page.getByRole("button", { name: "ثبّت طلبي" }).click();
    await expect(page.locator("main")).toContainText("المتجر مو شغّال هسه.");
    await expect(haveOrder(shop, product)).rejects.toMatchObject({ message: expect.stringContaining("not accepting new orders") });
    expect(await ordersOf(shop)).toHaveLength(0);
});

test("an order is found by phone, name and number, and nothing else is", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop);
    const wanted = await haveOrder(shop, product, { customer: "سارة محمود" });
    await haveOrder(shop, product, { customer: "حيدر جواد" });
    const page = await people.merchant(shop.owner);
    await page.goto("/orders");
    await expect(page.getByText("حيدر جواد")).toBeVisible();
    for (const words of ["سارة", wanted.order_id, wanted.phone]) {
        await type(page.getByPlaceholder("ابحث بالاسم أو الموبايل أو رقم الطلب..."), words);
        await expect(page.getByText("حيدر جواد")).toBeHidden();
        await expect(page.getByText("سارة محمود")).toBeVisible();
        await type(page.getByPlaceholder("ابحث بالاسم أو الموبايل أو رقم الطلب..."), "");
        await expect(page.getByText("حيدر جواد")).toBeVisible();
    }
    expect((await stockOf(product)).reserved_quantity).toBe(2);
});
