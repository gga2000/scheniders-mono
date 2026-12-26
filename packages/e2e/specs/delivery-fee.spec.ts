import { db, rows } from "../src/backend";
import { cardOf, haveOrder, type OrderRow } from "../src/orders";
import { addProduct, changeStore, openShop } from "../src/shop";
import { expect, test } from "../src/test";

const feeOf = async (order: OrderRow): Promise<{ city: string; delivery_fee: number; price: number }> =>
    rows(db.from("orders").select("city, delivery_fee, price").eq("id", order.id).single());

test("an order moved to another governorate shows both delivery fees, and saves the one staff pick", async ({ people }) => {
    const shop = await openShop();
    await changeStore(shop, (saved) => ({ ...saved, commerce: { ...saved.commerce, shipping: { default_rate: { fee_iqd: 5_000 }, rates: { BA: { fee_iqd: 8_000 } } } } }));
    const order = await haveOrder(shop, await addProduct(shop), { status: "new" });

    const page = await people.merchant(shop.owner);
    await page.goto("/orders");
    await cardOf(page, order).getByTitle("تعديل الطلب").click();
    const window = page.getByRole("dialog").first();
    await window.locator("[data-order-window-products]").dblclick({ position: { x: 300, y: 20 } });
    const choice = window.locator("[data-fee-choice]");
    await expect(window.locator("[data-order-window-rail-edit]")).toBeVisible();
    await expect(choice).toHaveCount(0);

    await window.locator("[data-governorate-picker]").click();
    await page.getByRole("option", { name: /البصرة/ }).getByRole("button").click();
    await expect(choice).toBeVisible();
    await expect(choice.getByRole("button", { name: /خليها/ })).toHaveAttribute("aria-pressed", "true");
    await choice.getByRole("button", { name: /سوّيها/ }).click();
    await expect(choice.getByRole("button", { name: /سوّيها/ })).toHaveAttribute("aria-pressed", "true");
    await expect(choice.getByRole("button", { name: /خليها/ })).toHaveAttribute("aria-pressed", "false");
    await expect(window.locator("[data-order-window-total]")).toContainText("8,000");
    await window.getByRole("button", { name: "حفظ التعديلات" }).click();
    await expect.poll(() => feeOf(order)).toMatchObject({ city: "البصرة", delivery_fee: 8_000, price: 25_000 });
});
