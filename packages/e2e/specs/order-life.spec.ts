import { readFile } from "node:fs/promises";
import { db, rows } from "../src/backend";
import { cardOf, expectStatus, haveOrder, orderById, ordersOf, setStatus, stockOf } from "../src/orders";
import { addProduct, balanceOf, openPaidShop, openShop, setDeliveryFee, uniquePhone } from "../src/shop";
import { expect, test, type, type People } from "../src/test";
import type { Download, Page } from "@playwright/test";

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
    await form.getByRole("button", { name: "2,000", exact: true }).click();
    await form.getByRole("button", { name: "إنشاء الطلب" }).click();

    await expect(form).toBeHidden();
    await expect(page.getByText("سارة محمود")).toBeVisible();
    const [order, ...others] = await ordersOf(shop);
    expect(others).toHaveLength(0);
    // The merchant already spoke to the customer, so an order typed in is a confirmed one.
    expect(order).toMatchObject({ status: "confirmed", price: 23_000, discount_amount: 2_000, customer_name: "سارة محمود" });
});

test("a typed order starts with the shop's delivery price on it, until the shop stops that for every order", async ({ people }) => {
    const shop = await openShop();
    await setDeliveryFee(shop, 7_000);
    await addProduct(shop, { name: "عطر الورد", price: 25_000 });
    const page = await people.merchant(shop.owner);
    await page.goto("/orders");
    const form = page.getByRole("dialog", { name: "طلب جديد" });
    const delivery = form.getByRole("button", { name: /^(التوصيل لبغداد|أجور التوصيل)$/ });
    const startOrder = async (customer: string) => {
        await page.getByRole("button", { name: "طلب جديد" }).first().click();
        await type(form.getByLabel("رقم الموبايل"), uniquePhone());
        await type(form.getByLabel("اسم الزبون"), customer);
        await form.getByRole("button", { name: "اختار المحافظة" }).click();
        await page.getByRole("option", { name: "بغداد" }).click();
        await type(form.getByLabel("العنوان الكامل"), "المنصور، شارع 14 رمضان");
        await form.getByRole("button", { name: "إضافة منتج" }).click();
        const picker = page.getByRole("dialog", { name: "اختار المنتجات" });
        await picker.getByRole("button", { name: "ضيف عطر الورد" }).click();
        await picker.getByRole("button", { name: "إضافة (1)" }).click();
    };
    const save = async (customer: string) => {
        await form.getByRole("button", { name: "إنشاء الطلب" }).click();
        await expect(form).toBeHidden();
        return (await ordersOf(shop)).find((order) => order.customer_name === customer);
    };

    await startOrder("سارة محمود");
    await expect(delivery).toHaveAttribute("aria-pressed", "true");
    await expect(form.getByText(/المندوب يستلم .*32,000/)).toBeVisible();
    expect(await save("سارة محمود")).toMatchObject({ price: 25_000, delivery_fee: 7_000 });

    await startOrder("نور علي");
    await delivery.click();
    await form.getByRole("button", { name: "أسعاري شاملة التوصيل، طفّيه لكل الطلبات" }).click();
    await expect(page.getByText("طفّينا إضافة التوصيل لكل الطلبات", { exact: true })).toBeVisible();
    expect(await save("نور علي")).toMatchObject({ price: 25_000, delivery_fee: 0 });

    await page.reload();
    await startOrder("حيدر جواد");
    await expect(delivery).toHaveAttribute("aria-pressed", "false");
    expect(await save("حيدر جواد")).toMatchObject({ price: 25_000, delivery_fee: 0 });

    await page.goto("/settings?section=delivery-fees");
    const always = page.getByRole("switch", { name: /التوصيل على الطلبات اللي تكتبها/ });
    await expect(always).not.toBeChecked();
    await always.click();
    await expect(always).toBeChecked();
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

test("a shop with its own driver ticks the payment by pressing completed, a Prime shop still ticks it by hand", async ({ people }) => {
    const paymentAfterCompleting = async (courier: "other" | "prime") => {
        const shop = await openShop();
        await rows(db.from("app_settings").upsert({ tenant_id: shop.id, key: "dispatch", value: { courier } }, { onConflict: "tenant_id,key" }).select("key"));
        const order = await haveOrder(shop, await addProduct(shop), { status: "delivered" });
        const page = await people.merchant(shop.owner);
        await page.goto("/orders");
        const tick = cardOf(page, order).getByRole("button", { name: /^(أشّر لما يتطابق مبلغ المندوب|تأكّدنا من الدفع)/ });
        await expect(tick).toHaveAttribute("aria-pressed", "false");
        await setStatus(page, order, "تم التوصيل", "مكتمل");
        await expectStatus(order.id, "completed");
        return { page, order, tick };
    };

    const own = await paymentAfterCompleting("other");
    await expect(own.tick).toHaveAttribute("aria-pressed", "true");
    // Pressed by mistake: the tick goes back with it.
    await setStatus(own.page, own.order, "مكتمل", "تم التوصيل");
    await expect(own.tick).toHaveAttribute("aria-pressed", "false");

    const prime = await paymentAfterCompleting("prime");
    await prime.page.reload();
    await expect(prime.tick).toHaveAttribute("aria-pressed", "false");
});

/** Moves the ticked orders to a status from the menu in their bar. */
async function moveTicked(page: Page, to: string): Promise<void> {
    await page.getByRole("button", { name: "غيّر الحالة" }).click();
    await page.getByRole("menuitem", { name: to, exact: true }).click();
}

/** Three orders of one shop, all ticked on the orders page, and the bar that opens for them. */
async function tickThree(people: People, status: string) {
    const shop = await openPaidShop(10_000);
    const product = await addProduct(shop, { stock: 10 });
    const one = await haveOrder(shop, product, { status, customer: "سارة محمود" });
    const two = await haveOrder(shop, product, { status, customer: "حيدر جواد" });
    const three = await haveOrder(shop, product, { status, customer: "نور علي" });
    const page = await people.merchant(shop.owner);
    await page.goto("/orders");
    for (const order of [one, two, three]) await expect(cardOf(page, order)).toBeVisible();
    await page.getByTitle("تحديد الكل").click();
    const bar = page.getByRole("button", { name: "إرسال رسالة واتساب" }).locator("..");
    return { shop, product, page, bar, one, two, three };
}

test("many orders move at once, and the page says so", async ({ people }) => {
    const { product, page, bar, one, two, three } = await tickThree(people, "new");
    await bar.getByRole("button", { name: "تأكيد", exact: true }).click();
    await expect(page.getByText("3 طلبات صارت مؤكد", { exact: true })).toBeVisible();
    for (const order of [one, two, three]) await expectStatus(order.id, "confirmed");
    await expect.poll(() => stockOf(product)).toMatchObject({ stock_quantity: 10, reserved_quantity: 3 });

    // Again without a reload: the page must know the orders as its own first move left them.
    await page.getByTitle("تحديد الكل").click();
    await moveTicked(page, "قيد التوصيل");
    await expect(page.getByText("3 طلبات صارت قيد التوصيل", { exact: true })).toBeVisible();
    for (const order of [one, two, three]) await expectStatus(order.id, "in_transit");
});

test("many orders move at once, but not one a colleague just changed", async ({ people }) => {
    const { shop, page, one, two, three } = await tickThree(people, "confirmed");
    // The colleague's edit lands just before the move does.
    await page.route("**/rest/v1/orders?*", async (route) => {
        if (route.request().method() === "PATCH") {
            const { error } = await shop.owner.api.from("orders").update({ address_details: "المنصور، قرب المتحف" }).eq("id", three.id);
            expect(error).toBeNull();
        }
        await route.continue();
    });
    await moveTicked(page, "قيد التوصيل");
    await expect(page.getByText("ما تحدّثت 1 من 3", { exact: true })).toBeVisible();
    await expect(page.getByText(`غيّرها أحد قبلك: 1. حدّث الصفحة وجرّب مرة ثانية. الطلبات: #${three.order_id}`, { exact: true })).toBeVisible();
    await expectStatus(one.id, "in_transit");
    await expectStatus(two.id, "in_transit");
    expect((await orderById(three.id)).status).toBe("confirmed");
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
    await page.getByRole("button", { name: "اطبع", exact: true }).click();
    await expect.poll(async () => (await orderById(order.id)).print_count).toBe(1);
    expect((await orderById(order.id)).printed_at).not.toBeNull();
});

test("with part of the run packed, the desk's ship button is still whole on a small laptop", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop);
    const packed = await haveOrder(shop, product);
    await haveOrder(shop, product, { customer: "حيدر جواد" });
    await rows(db.from("order_packs").insert({ order_id: packed.id, tenant_id: shop.id, state: "packed", verified: "barcode" }).select("order_id"));
    const page = await people.merchant(shop.owner);
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto("/printing");
    await expect(page.getByTestId("desk-ship-packed")).toBeInViewport({ ratio: 1 });
    await expect(page.locator('[data-guide="desk-print"]')).toBeInViewport({ ratio: 1 });
});

test("a shop without Prime hands its run to its own driver: the labels alone, no Prime file", async ({ people }) => {
    const shop = await openShop();
    const order = await haveOrder(shop, await addProduct(shop));
    const page = await people.merchant(shop.owner);
    const files: Download[] = [];
    page.on("download", (file) => files.push(file));
    await page.goto("/printing");
    await page.getByRole("button", { name: "سلّم للمندوب · 1" }).click();
    const run = page.getByRole("dialog");
    await expect(run.getByRole("radio", { name: "مندوبي أو شركة ثانية" })).toBeChecked();
    await run.getByRole("button", { name: "سلّم للمندوب · 1" }).click();
    await expect(page.getByText("طلب واحد صار «قيد التوصيل»", { exact: true })).toBeVisible();
    await expectStatus(order.id, "in_transit");
    // The labels and nothing else. Told by what is inside: the machine's own language decides how the name is kept.
    expect(files).toHaveLength(1);
    expect((await readFile(await files[0].path())).subarray(0, 4).toString()).toBe("%PDF");
    expect((await orderById(order.id)).print_count).toBe(1);
});

test("a confirmed order prints its label from its own card, and then ships", async ({ people }) => {
    const shop = await openShop();
    const order = await haveOrder(shop, await addProduct(shop), { quantity: 2, customer: "حيدر جواد" });
    const page = await people.merchant(shop.owner);
    // The label's window prints itself and closes. Here it stays open, to be read.
    await page.addInitScript(() => {
        const open = window.open.bind(window);
        window.open = (...to) => {
            const opened = open(...to);
            if (opened) opened.print = () => {};
            return opened;
        };
    });
    await page.goto("/orders");
    const card = cardOf(page, order);
    const opened = page.waitForEvent("popup");
    await card.getByRole("button", { name: "اطبع الوصل", exact: true }).click();
    const label = (await opened).locator("body");
    for (const text of ["حيدر جواد", order.order_id, "55,000"]) await expect(label).toContainText(text);
    await expect(card.getByRole("button", { name: "انطبع", exact: true })).toBeVisible();
    expect(await orderById(order.id)).toMatchObject({ status: "confirmed", print_count: 1 });

    // Printing changed the order: the card must know it, or the next press is refused as someone else's change.
    await card.getByRole("button", { name: "للتوصيل", exact: true }).click();
    await expectStatus(order.id, "in_transit");
});
