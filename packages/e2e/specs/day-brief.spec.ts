import type { Page } from "@playwright/test";
import { db, rows } from "../src/backend";
import { haveOrder, type OrderRow } from "../src/orders";
import { addProduct, openPaidShop, type Shop } from "../src/shop";
import { expect, test } from "../src/test";

const HOUR = 3_600_000;
/** Midnight in Baghdad, the day's own start. */
const midnight = (): number => Math.floor((Date.now() + 3 * HOUR) / (24 * HOUR)) * 24 * HOUR - 3 * HOUR;

async function orderedAt(order: OrderRow, at: number): Promise<void> {
    await rows(db.from("orders").update({ created_at: new Date(at).toISOString() }).eq("id", order.id).select("id"));
}

/** A shop some days old: one order came at midnight, two yesterday at noon. */
async function shopWithANight(): Promise<Shop> {
    const shop = await openPaidShop();
    await rows(db.from("tenants").update({ created_at: new Date(midnight() - 72 * HOUR).toISOString() }).eq("id", shop.id).select("id"));
    const product = await addProduct(shop);
    await orderedAt(await haveOrder(shop, product, { status: "new" }), midnight());
    for (const customer of ["حيدر علي", "نور حسن"]) await orderedAt(await haveOrder(shop, product, { customer }), midnight() - 12 * HOUR);
    return shop;
}

/** The brief starts at 5 AM; the page's clock says half past nine whenever this runs. */
async function inTheMorning(opening: Promise<Page>): Promise<Page> {
    const page = await opening;
    await page.clock.install({ time: midnight() + 9.5 * HOUR });
    return page;
}

test("the morning card comes once a day, says the night, and leads to the work", async ({ people }) => {
    const shop = await shopWithANight();
    const page = await inTheMorning(people.merchant(shop.owner));
    const card = page.getByTestId("day-brief");

    await page.goto("/orders");
    await expect(card).toBeVisible();
    await expect(card.getByRole("heading", { level: 2 })).toHaveText(/وانت نايم إجاك\s*طلب واحد/);
    await expect(card.getByTestId("day-brief-toPack")).toContainText("2");
    // Sales stay covered until the eye is pressed.
    const sales = card.getByTestId("day-brief-sales");
    await expect(sales).toContainText("••••••");
    await sales.click();
    await expect(sales).toContainText("0");

    await card.getByTestId("day-brief-waiting").getByRole("button").click();
    await expect(page).toHaveURL(/\/orders\?status=new/);
    await expect(card).toBeHidden();

    // Seen is seen: not after a reload, and not on the person's other device.
    const phone = await inTheMorning(people.merchant(shop.owner));
    for (const screen of [page, phone]) {
        await screen.goto("/dashboard");
        await expect(screen.getByRole("button", { name: "ملخص الصباح" })).toBeVisible();
        await screen.waitForTimeout(2_500);
        await expect(screen.getByTestId("day-brief")).toBeHidden();
    }

    // The sun beside the greeting brings it back.
    await phone.getByRole("button", { name: "ملخص الصباح" }).click();
    await expect(phone.getByTestId("day-brief")).toBeVisible();
    await phone.keyboard.press("Escape");
    await expect(phone.getByTestId("day-brief")).toBeHidden();
});

test("the morning after a shop's best day, the card says so", async ({ people }) => {
    const shop = await openPaidShop();
    await rows(db.from("tenants").update({ created_at: new Date(midnight() - 30 * 24 * HOUR).toISOString() }).eq("id", shop.id).select("id"));
    const product = await addProduct(shop);
    // Three weeks ago one order; yesterday three, a minute apart (orders on one instant are an import, and set no record).
    await orderedAt(await haveOrder(shop, product), midnight() - 21 * 24 * HOUR + 11 * HOUR);
    for (const minute of [1, 2, 3]) await orderedAt(await haveOrder(shop, product), midnight() - 12 * HOUR + minute * 60_000);

    const page = await inTheMorning(people.merchant(shop.owner));
    await page.goto("/orders");
    const card = page.getByTestId("day-brief");
    await expect(card.getByRole("heading", { level: 2 })).toHaveText(/البارحة إجانا\s*3 طلبات/);
    await expect(card.getByTestId("day-brief-win")).toHaveText("أحسن يوم من بدينا");
});

test("a shop on its first day is left alone", async ({ people }) => {
    const shop = await openPaidShop();
    await haveOrder(shop, await addProduct(shop), { status: "new" });
    const page = await inTheMorning(people.merchant(shop.owner));
    const read = page.waitForResponse(/rpc\/get_day_brief/);
    await page.goto("/orders");
    expect((await read).ok()).toBe(true);
    await page.waitForTimeout(2_500);
    await expect(page.getByTestId("day-brief")).toBeHidden();
});
