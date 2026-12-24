import { db, rows } from "../src/backend";
import { cardOf, expectStatus, haveOrder, orderById, stockOf, type OrderRow } from "../src/orders";
import { addProduct, balanceOf, openPaidShop } from "../src/shop";
import { expect, test } from "../src/test";
import type { Page } from "@playwright/test";

/** Types the parcel's number at the returns desk and gives its reason. */
async function openParcel(page: Page, order: OrderRow): Promise<void> {
    await page.goto("/returns");
    await page.getByPlaceholder(/اكتب أو الصق رقم الطلب/).fill(order.order_id);
    await page.getByRole("button", { name: "إضافة", exact: true }).click();
    await expect(page.getByText(`طلب #${order.order_id}`)).toBeVisible();
    await page.getByRole("button", { name: "اختار السبب" }).click();
    await page.getByRole("listbox").getByRole("option", { name: "رفض العميل" }).click();
}

test("a parcel that comes back goes back on the shelf and costs no fee", async ({ people }) => {
    const shop = await openPaidShop(10_000);
    const product = await addProduct(shop, { stock: 10 });
    const order = await haveOrder(shop, product, { status: "in_transit", quantity: 2 });
    expect(await stockOf(product)).toMatchObject({ stock_quantity: 8 });

    const page = await people.merchant(shop.owner);
    await openParcel(page, order);
    await page.getByRole("button", { name: "تأكيد والتالي" }).click();
    await expectStatus(order.id, "rejected");
    await expect.poll(() => stockOf(product)).toEqual({ stock_quantity: 10, reserved_quantity: 0, open_box_quantity: 0 });
    expect(await balanceOf(shop.id)).toBe(10_000);

    // The same parcel scanned twice must not count twice.
    const again = await shop.owner.api.rpc("process_return", {
        _order_id: order.id, _tenant_id: shop.id, _reason_label: "x", _changed_by_name: "x", _changed_by_avatar: null,
        _destinations: [{ product_id: product.id, quantity: 2, dest: "write_off" }],
    });
    expect(again.error).not.toBeNull();
    expect((await stockOf(product)).stock_quantity).toBe(10);
});

test("a damaged parcel is written off", async ({ people }) => {
    const shop = await openPaidShop();
    const product = await addProduct(shop, { stock: 10 });
    const order = await haveOrder(shop, product, { status: "in_transit", quantity: 2 });
    const page = await people.merchant(shop.owner);
    await openParcel(page, order);
    await page.getByRole("button", { name: "تالف" }).click();
    await page.getByRole("button", { name: "تأكيد والتالي" }).click();
    await expectStatus(order.id, "rejected");
    await expect.poll(() => stockOf(product)).toEqual({ stock_quantity: 8, reserved_quantity: 0, open_box_quantity: 0 });
});

test("one piece of a delivered order is refunded and comes back to the shelf", async ({ people }) => {
    const shop = await openPaidShop(10_000);
    const product = await addProduct(shop, { price: 25_000, stock: 10 });
    const order = await haveOrder(shop, product, { status: "delivered", quantity: 2, customer: "نور علي" });
    await expect.poll(() => stockOf(product)).toMatchObject({ stock_quantity: 8 });
    const page = await people.merchant(shop.owner);
    await page.goto("/orders");
    await cardOf(page, order).getByText("نور علي").click();
    await page.getByRole("dialog").getByRole("button", { name: /سترجاع/ }).click();

    const sheet = page.getByRole("dialog", { name: /استرجاع مبلغ الطلب/ });
    await sheet.getByRole("button", { name: "استرجاع قطعة أقل" }).click();
    await sheet.getByRole("button", { name: "لم يعجب الزبون المنتج" }).click();
    await sheet.getByRole("button", { name: /إنشاء الاسترجاع .*25,000/ }).click();
    await expect(sheet).toBeHidden();

    const refund = await rows(db.from("orders").select("id, status, price, is_return").eq("original_order_id", order.id).single());
    expect(refund).toMatchObject({ status: "return_pending", price: -25_000, is_return: true });
    expect((await orderById(order.id)).status).toBe("delivered");

    const line = await rows(db.from("after_sale_items").select("id, qty, amount").eq("order_id", refund.id).single());
    expect(line).toMatchObject({ qty: 1, amount: 25_000 });
    const received = await shop.owner.api.rpc("receive_after_sale_item", { _tenant_id: shop.id, _item_id: line.id, _condition: "sealed" });
    expect(received.error).toBeNull();
    expect((await stockOf(product)).stock_quantity).toBe(9);

    // The refund itself is free: the wallet paid for the delivery and nothing else.
    const paid = await shop.owner.api.from("orders").update({ status: "refund_delivered" }).eq("id", refund.id);
    expect(paid.error).toBeNull();
    expect(await balanceOf(shop.id)).toBe(10_000 - 55);

    // Three pieces of a two-piece order can never be given back.
    const tooMany = await shop.owner.api.rpc("create_after_sale_order", {
        _tenant_id: shop.id, _original_order_id: order.id, _kind: "refund", _lines: [{ original_line: 0, qty: 2 }],
    });
    expect(tooMany.error).not.toBeNull();
});
