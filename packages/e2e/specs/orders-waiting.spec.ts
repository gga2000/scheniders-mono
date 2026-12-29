import { db, rows } from "../src/backend";
import { cardOf, expectStatus, haveOrder, setStatus, type OrderRow } from "../src/orders";
import { addProduct, openShop } from "../src/shop";
import { expect, test } from "../src/test";

/** As if it came in that many days ago. */
async function cameInDaysAgo(order: OrderRow, days: number): Promise<void> {
    await rows(db.from("orders").update({ created_at: new Date(Date.now() - days * 86_400_000).toISOString() }).eq("id", order.id).select("id"));
}

test("orders from before today that still wait are one tap away, until each is answered", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop);
    const lastNight = await haveOrder(shop, product, { status: "new", customer: "زينب كريم" });
    const spokenTo = await haveOrder(shop, product, { status: "contacted", customer: "حيدر جواد" });
    const answered = await haveOrder(shop, product, { status: "confirmed", customer: "مريم صالح" });
    await cameInDaysAgo(lastNight, 1);
    await cameInDaysAgo(spokenTo, 3);
    await cameInDaysAgo(answered, 1);
    const today = await haveOrder(shop, product, { status: "new", customer: "نور علي" });

    const page = await people.merchant(shop.owner);
    await page.goto("/orders");
    // The page opens on today, as it always did.
    await expect(cardOf(page, today)).toBeVisible();
    await expect(cardOf(page, lastNight)).toBeHidden();
    await page.getByRole("button", { name: "طلبين ينتظروك من قبل اليوم شوفها" }).click();
    await expect(cardOf(page, lastNight)).toBeVisible();
    await expect(cardOf(page, spokenTo)).toBeVisible();
    await expect(cardOf(page, answered)).toBeHidden();
    await expect(cardOf(page, today)).toBeHidden();

    // An answered one leaves the list and the number, without a reload.
    await setStatus(page, lastNight, "جديد", "مؤكد");
    await expectStatus(lastNight.id, "confirmed");
    await expect(page.getByRole("button", { name: "طلب واحد ينتظرك من قبل اليوم ارجع للطلبات" })).toBeVisible();
    await expect(cardOf(page, lastNight)).toBeHidden();

    await setStatus(page, spokenTo, "تم الاتصال", "مؤكد");
    await expect(page.getByRole("heading", { name: "خلّصت كل الطلبات القديمة" })).toBeVisible();
    await page.getByRole("button", { name: "ارجع للطلبات" }).click();
    await expect(cardOf(page, today)).toBeVisible();
    await expect(page.getByText("من قبل اليوم")).toBeHidden();
});
