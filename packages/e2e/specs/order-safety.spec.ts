import type { Page } from "@playwright/test";
import { db, rows, storeUrl } from "../src/backend";
import { cardOf, fillOrder, haveOrder, orderById, ordersOf } from "../src/orders";
import { addProduct, openShop, setDeliveryFee, uniquePhone } from "../src/shop";
import { expect, test, type } from "../src/test";

/** The line of the order form that says what the shopper will pay. */
const totalLine = (page: Page) => page.getByText("المجموع", { exact: true }).locator("../..");
/** The order form's own button: after a reload the bar at the bottom shows a second one with the same words. */
const placeButton = (page: Page) => page.locator("#direct-order-submit");

test("delivery gets dearer while the shopper fills the form: no order until they agree to the new total", async ({ people }) => {
    const shop = await openShop();
    await setDeliveryFee(shop, 5_000);
    const product = await addProduct(shop, { price: 25_000 });
    const page = await people.shopper();
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await fillOrder(page, uniquePhone());
    await expect(totalLine(page)).toContainText("30,000");

    await setDeliveryFee(shop, 8_000);
    await placeButton(page).click();
    await expect(page.getByText("صار مجموع طلبك")).toContainText("33,000");
    expect(await ordersOf(shop)).toHaveLength(0);

    await expect(totalLine(page)).toContainText("33,000");
    await placeButton(page).click();
    await expect(page).toHaveURL(/\/checkout\/success/);
    const orders = await ordersOf(shop);
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({ price: 25_000, delivery_fee: 8_000 });
});

test("the shop's answer is lost on the way and the shopper tries again after a reload: still one order", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop);
    const page = await people.shopper();
    // Every try reaches the shop (the form repeats by itself), but the phone hears nothing back.
    let deaf = true;
    await page.route("**/api/checkout/orders", async (route) => {
        const request = route.request();
        if (!deaf || request.method() !== "POST") return route.fallback();
        const url = new URL(request.url());
        const host = url.host;
        // This process, unlike the browser, does not know that every *.localhost name is this machine.
        url.hostname = "localhost";
        await route.fetch({ url: url.href, headers: { ...request.headers(), host } });
        await route.abort("connectionreset");
    });
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await fillOrder(page, uniquePhone());
    await placeButton(page).click();
    await expect.poll(async () => (await ordersOf(shop)).length).toBe(1);
    await expect(placeButton(page)).toBeEnabled();

    deaf = false;
    await page.reload();
    await expect(page.getByLabel("اسمك")).toHaveValue("علي حسن");
    await placeButton(page).click();
    await expect(page).toHaveURL(/\/checkout\/success/);
    const orders = await ordersOf(shop);
    expect(orders).toHaveLength(1);
    await expect(page.locator("body")).toContainText(orders[0].order_id);
});

test("a shop that is paused takes no order but keeps the shopper to call back", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop);
    const phone = uniquePhone();
    const page = await people.shopper();
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await fillOrder(page, phone);
    await rows(db.from("tenants").update({ status: "limited", restrictions: { blocks: { new_orders: true } } }).eq("id", shop.id).select("id"));

    await placeButton(page).click();
    await expect(page.getByText("المتجر موقّف الطلبات هسه.")).toBeVisible();
    expect(await ordersOf(shop)).toHaveLength(0);
    const leads = (): Promise<{ customer_name: string | null }[]> =>
        rows(db.from("abandoned_carts").select("customer_name").eq("tenant_id", shop.id).eq("phone", phone));
    await expect.poll(leads).toEqual([{ customer_name: "علي حسن" }]);
});

test("the order rehearsal goes through the real door, leaves nothing, and says when a store cannot sell", async () => {
    const shop = await openShop();
    const product = await addProduct(shop, { price: 25_000, stock: 5 });
    const stock = () => rows(db.from("products").select("stock_quantity, reserved_quantity").eq("id", product.id));
    const before = await stock();
    const demo = (is_demo: boolean) => rows(db.from("tenants").update({ is_demo }).eq("id", shop.id).select("id"));
    await demo(true);
    try {
        expect(await rows(db.rpc("system_rehearse_order"))).toEqual({ ok: true });
        await rows(db.from("tenants").update({ status: "limited", restrictions: { blocks: { new_orders: true } } }).eq("id", shop.id).select("id"));
        expect(await rows(db.rpc("system_rehearse_order"))).toMatchObject({ ok: false });
    } finally {
        // Only one store may be the demo store.
        await demo(false);
    }
    expect(await ordersOf(shop)).toHaveLength(0);
    expect(await stock()).toEqual(before);
});

test("two people edit one order: different fields are both kept, the same field asks whose stays", async ({ people }) => {
    const shop = await openShop();
    const order = await haveOrder(shop, await addProduct(shop));
    const page = await people.merchant(shop.owner);
    /** What a colleague saves from another computer meanwhile. */
    const colleague = (change: object) => rows(shop.owner.api.from("orders").update(change).eq("id", order.id).select("id"));
    const saved = (): Promise<{ notes: string | null; address_details: string }> =>
        rows(db.from("orders").select("notes, address_details").eq("id", order.id).single());
    const dialog = page.getByRole("dialog").first();
    const note = dialog.locator('[data-edit-field="notes"]');
    const edit = async (text: string) => {
        await dialog.getByRole("button", { name: "تعديل", exact: true }).click();
        await type(note, text);
    };

    await page.goto("/orders");
    await cardOf(page, order).getByText("زينب كريم").first().click();
    await edit("اتصل قبل ما توصل");
    await colleague({ address_details: "الجادرية، قرب الجامعة" });
    await dialog.getByRole("button", { name: "حفظ التعديلات" }).click();
    await expect(note).toHaveCount(0);
    expect(await saved()).toEqual({ notes: "اتصل قبل ما توصل", address_details: "الجادرية، قرب الجامعة" });

    await edit("التسليم بعد العصر");
    await colleague({ notes: "الزبونة تريد فاتورة" });
    await dialog.getByRole("button", { name: "حفظ التعديلات" }).click();
    const clash = page.getByRole("dialog", { name: "الطلب تغيّر وانت دتعدّل" });
    await expect(clash).toContainText("الزبونة تريد فاتورة");
    await expect(clash).toContainText("التسليم بعد العصر");
    expect((await saved()).notes).toBe("الزبونة تريد فاتورة");
    await clash.getByRole("button", { name: "احفظ تعديلي" }).click();
    await expect(clash).toHaveCount(0);
    await expect.poll(async () => (await saved()).notes).toBe("التسليم بعد العصر");
    expect((await orderById(order.id)).status).toBe("confirmed");
});
