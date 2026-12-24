import { db, rows } from "../src/backend";
import { expectStatus, haveOrder, orderById, ordersOf, setStatus, stockOf } from "../src/orders";
import { addProduct, balanceOf, openPaidShop, openShop, uniquePhone } from "../src/shop";
import { expect, test, type } from "../src/test";

const FEE = 55;

test("a new order is entered by hand", async ({ people }) => {
    const shop = await openShop();
    await addProduct(shop, { name: "عطر العنبر", price: 25_000 });
    const page = await people.merchant(shop.owner);
    await page.goto("/orders");
    await page.getByRole("button", { name: "طلب جديد" }).click();
    const form = page.getByRole("dialog", { name: "طلب جديد" });

    const phone = uniquePhone();
    await type(form.getByLabel("رقم الموبايل"), phone);
    await type(form.getByLabel("اسم الزبون"), "سارة محمود");
    await form.getByRole("button", { name: "اختار المحافظة" }).click();
    await page.getByRole("option", { name: "البصرة" }).click();
    await type(form.getByLabel("العنوان الكامل"), "العشار، قرب الكورنيش");
    await form.getByRole("button", { name: "إضافة منتج" }).click();
    const picker = page.getByRole("dialog", { name: "اختار المنتجات" });
    await picker.getByRole("button", { name: "ضيف عطر العنبر" }).click();
    await picker.getByRole("button", { name: "إضافة (1)" }).click();
    await expect(form.getByText("عطر العنبر")).toBeVisible();
    await form.getByRole("button", { name: "إنشاء الطلب" }).click();

    await expect(form).toBeHidden();
    await expect(page.getByText("سارة محمود")).toBeVisible();
    const [order, ...others] = await ordersOf(shop);
    expect(others).toHaveLength(0);
    // The merchant already spoke to the customer, so an order typed in is a confirmed one.
    expect(order).toMatchObject({ status: "confirmed", price: 25_000, customer_name: "سارة محمود" });
});

test("confirm, dispatch, deliver: the stock leaves once and the wallet pays one fee", async ({ people }) => {
    const shop = await openPaidShop(10_000);
    const product = await addProduct(shop, { stock: 10 });
    const order = await haveOrder(shop, product, { status: "new", quantity: 2 });
    const page = await people.merchant(shop.owner);
    await page.goto("/orders");

    await setStatus(page, order, "جديد", "مؤكد");
    await expectStatus(order.id, "confirmed");
    await expect.poll(() => stockOf(product)).toMatchObject({ stock_quantity: 10, reserved_quantity: 2 });

    await setStatus(page, order, "مؤكد", "قيد التوصيل");
    await expectStatus(order.id, "in_transit");
    expect(await balanceOf(shop.id)).toBe(10_000);

    await setStatus(page, order, "قيد التوصيل", "تم التوصيل");
    await expectStatus(order.id, "delivered");
    await expect.poll(() => stockOf(product)).toMatchObject({ stock_quantity: 8, reserved_quantity: 0 });
    await expect.poll(() => balanceOf(shop.id)).toBe(10_000 - FEE);

    // "Completed" is the same delivery counted once, and a delivery undone gives the fee back.
    await setStatus(page, order, "تم التوصيل", "مكتمل");
    await expectStatus(order.id, "completed");
    expect(await balanceOf(shop.id)).toBe(10_000 - FEE);
    await setStatus(page, order, "مكتمل", "مؤكد");
    await expectStatus(order.id, "confirmed");
    await expect.poll(() => balanceOf(shop.id)).toBe(10_000);
    await expect.poll(() => stockOf(product)).toMatchObject({ stock_quantity: 10, reserved_quantity: 2 });
});

test("a delivery during the trial is free", async () => {
    const shop = await openShop();
    const order = await haveOrder(shop, await addProduct(shop), { status: "in_transit" });
    const { error } = await shop.owner.api.from("orders").update({ status: "delivered" }).eq("id", order.id);
    expect(error).toBeNull();
    expect((await orderById(order.id)).status).toBe("delivered");
    expect(await balanceOf(shop.id)).toBe(0);
    expect(await rows(db.from("wallet_transactions").select("id").eq("tenant_id", shop.id))).toHaveLength(0);
});

test("the shipping desk prints the label and remembers it", async ({ people }) => {
    const shop = await openShop();
    const order = await haveOrder(shop, await addProduct(shop), { quantity: 2, customer: "حيدر جواد" });
    const page = await people.merchant(shop.owner);
    // A headless browser has no print window: count the calls instead.
    await page.addInitScript(() => {
        window.print = () => window.top?.document.body.setAttribute("data-printed", "yes");
    });
    await page.goto("/printing");
    const label = page.frameLocator("iframe").first();
    await expect(label.locator("body")).toContainText("حيدر جواد");
    await expect(label.locator("body")).toContainText(order.order_id);
    await expect(label.locator("body")).toContainText("55,000");
    await page.getByRole("button", { name: "طباعة مباشرة" }).click();
    await expect.poll(async () => (await orderById(order.id)).print_count).toBe(1);
    expect((await orderById(order.id)).printed_at).not.toBeNull();
});
