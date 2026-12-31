import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { anonymous, db, rows } from "../src/backend";
import { haveOrder } from "../src/orders";
import { addProduct, hire, openPaidShop, openShop, type Shop } from "../src/shop";
import { expect, test } from "../src/test";

const goalOf = async (shop: Shop): Promise<number | null> => {
    const found: { daily_orders: number }[] = await rows(db.from("store_goals").select("daily_orders").eq("tenant_id", shop.id));
    return found[0]?.daily_orders ?? null;
};
const setGoal = (shop: Shop, daily_orders: number) => rows(shop.owner.api.from("store_goals").upsert({ tenant_id: shop.id, daily_orders }).select("tenant_id"));
const monthGoalOf = async (shop: Shop): Promise<{ kind: string; amount: number } | null> =>
    (await rows(db.from("store_month_goals").select("kind, amount").eq("tenant_id", shop.id)))[0] ?? null;
const DAY_MS = 86_400_000;
const baghdadDay = (at: number) => new Date(at + 3 * 3_600_000).toISOString().slice(0, 10);
/**
 * A shop in its first days has a Home of its own, with one step to do. After
 * them it gets the morning card from 5 AM, which lies over Home once a day:
 * its owner has had today's, so a test reads the same Home at any hour.
 */
const pastItsFirstDays = async (shop: Shop): Promise<void> => {
    await rows(db.from("tenants").update({ created_at: new Date(Date.now() - 30 * DAY_MS).toISOString() }).eq("id", shop.id).select("id"));
    const { error } = await shop.owner.api.rpc("mark_day_brief_seen", { p_tenant_id: shop.id });
    if (error) throw error;
};
/** There is no live connection on the throwaway backend: a new order is seen on the next visit. */
const home = async (page: Page) => {
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
};

/** A card slides 60 px as it comes, its button with it: a press before it has landed lets go beside the button. */
const closeWin = async (page: Page, kind: "first" | "goal") => {
    const card = page.getByTestId(`win-${kind}`);
    let top: number | undefined;
    await expect.poll(async () => {
        const before = top;
        top = (await card.boundingBox())?.y;
        return top !== undefined && top === before;
    }).toBe(true);
    await card.getByRole("button", { name: "سدّ" }).click();
    await expect(card).toHaveCount(0);
};

/** Waits as long as a card would take to come up, had one been waiting. */
const noWin = async (page: Page) => {
    await page.waitForTimeout(4_000);
    await expect(page.locator("[data-testid^=win-]")).toHaveCount(0);
};

test("a shop picks its goal on Home, changes it, and takes it away", async ({ people }) => {
    const shop = await openPaidShop();
    // Until its first order a new shop's Home does not ask.
    await pastItsFirstDays(shop);
    const page = await people.merchant(shop.owner);
    await home(page);
    await page.getByTestId("goal-ask").getByTestId("goal-pick-higher").click();
    await expect(page.getByTestId("goal-band")).toContainText("باقيلك 3 طلبات");
    expect(await goalOf(shop)).toBe(3);

    await page.reload();
    await page.getByTestId("goal-band").getByRole("button", { name: "غيّر الهدف" }).click();
    await page.getByTestId("goal-input").fill("٢٥");
    await page.getByTestId("goal-save").click();
    await expect(page.getByTestId("goal-band")).toContainText("باقيلك 25 طلب");
    expect(await goalOf(shop)).toBe(25);

    await page.getByTestId("goal-band").getByRole("button", { name: "غيّر الهدف" }).click();
    await page.getByTestId("goal-remove").click();
    await expect(page.getByTestId("goal-ask")).toBeVisible();
    expect(await goalOf(shop)).toBeNull();
});

test("only a shop's managers set its goal, and no other shop sees its day", async ({ people }) => {
    const [mine, theirs] = await Promise.all([openShop("متجري"), openShop("متجرهم")]);
    await setGoal(theirs, 7);

    const employee = await hire(theirs, "employee");
    expect((await employee.api.from("store_goals").update({ daily_orders: 1 }).eq("tenant_id", theirs.id).select("tenant_id")).data ?? []).toHaveLength(0);
    await employee.api.from("store_goals").delete().eq("tenant_id", theirs.id);
    expect(await rows(employee.api.rpc("get_shop_day", { p_tenant_id: theirs.id }))).toMatchObject({ goal: 7, orders: 0 });
    const page = await people.merchant(employee);
    await home(page);
    await expect(page.getByTestId("goal-band")).toBeVisible();
    await expect(page.getByTestId("goal-band").getByRole("button")).toHaveCount(0);

    for (const api of [mine.owner.api, anonymous()]) {
        expect((await api.rpc("get_shop_day", { p_tenant_id: theirs.id })).error).not.toBeNull();
        expect((await api.from("store_goals").select("daily_orders").eq("tenant_id", theirs.id)).data ?? []).toHaveLength(0);
        expect((await api.from("store_goals").upsert({ tenant_id: theirs.id, daily_orders: 1 })).error).not.toBeNull();
    }
    expect(await goalOf(theirs)).toBe(7);
});

test("the first order ever and the day's goal are each celebrated once, by real orders only", async ({ people }) => {
    test.setTimeout(90_000);
    const shop = await openPaidShop();
    const perfume = await addProduct(shop);
    await setGoal(shop, 2);
    const practice = await haveOrder(shop, perfume, { status: "new" });
    await rows(db.from("orders").update({ is_test: true }).eq("id", practice.id).select("id"));
    await haveOrder(shop, perfume, { status: "new", customer: "زينب كريم" });

    const page = await people.merchant({ ...shop.owner, sawFirstOrderOf: undefined });
    await home(page);
    await expect(page.getByTestId("goal-band")).toContainText("باقيلك طلب واحد");
    const first = page.getByTestId("win-first");
    await expect(first).toContainText("زينب كريم");
    await expect(first).toContainText("25,000 د.ع");
    await closeWin(page, "first");

    // On Home the band itself celebrates; no card says it a second time.
    await haveOrder(shop, perfume, { status: "new" });
    await home(page);
    await expect(page.getByTestId("goal-band")).toContainText("وصلت هدف اليوم");
    await expect(page.getByTestId("goal-cheer")).toBeAttached();
    await noWin(page);

    // Reached while the merchant is on another page: a card, once.
    await setGoal(shop, 3);
    await haveOrder(shop, perfume, { status: "new" });
    await page.goto("/orders");
    const card = page.getByTestId("win-goal");
    await expect(card).toBeVisible();
    // Ticking orders brings their bar to the bottom of the page: the card rises above it.
    await page.getByTitle("تحديد الكل").click();
    const bar = page.getByRole("toolbar", { name: /محدد/ });
    await expect.poll(async () => {
        const [above, below] = [await card.boundingBox(), await bar.boundingBox()];
        return above && below ? below.y - (above.y + above.height) : null;
    }).toBeGreaterThan(0);
    await closeWin(page, "goal");
    await home(page);
    await expect(page.getByTestId("goal-band")).toContainText("وصلت هدف اليوم");
    await noWin(page);
    await expect(page.getByTestId("goal-cheer")).toHaveCount(0);
});

test("a quiet shop's goal rests until an order comes in", async ({ people }) => {
    const shop = await openPaidShop();
    const perfume = await addProduct(shop);
    await setGoal(shop, 5);
    const old = await haveOrder(shop, perfume);
    await rows(db.from("orders").update({ created_at: new Date(Date.now() - 4 * 86_400_000).toISOString() }).eq("id", old.id).select("id"));

    const page = await people.merchant(shop.owner);
    await home(page);
    await expect(page.getByTestId("goal-rest")).toContainText("آخر طلب قبل 4 أيام");
    // Asleep, it still says what it is: here and on every other page.
    await expect(page.getByTestId("goal-rest")).toContainText("هدفك 5 طلبات باليوم");
    await page.goto("/orders");
    await expect(page.getByTestId("goal-pill")).toContainText("هدفك 5 طلبات باليوم");
    await page.goto("/products");
    await page.getByTestId("goal-mini").click();
    await expect(page.getByTestId("goal-panel").getByTestId("rest-band")).toContainText("هدفك 5 طلبات باليوم");
    await haveOrder(shop, perfume);
    await home(page);
    await expect(page.getByTestId("goal-band")).toContainText("باقيلك 4 طلبات");
});

test("a shop beats its records: a card for each, a shelf that keeps them, and its goal on every page", async ({ people }) => {
    test.setTimeout(90_000);
    const shop = await openPaidShop();
    const perfume = await addProduct(shop);
    // Three weeks ago a day of two orders, an hour apart; today a day of four within the hour.
    const daysAgo = (days: number, hour: number) => new Date(Date.parse(`${baghdadDay(Date.now() - days * DAY_MS)}T00:00:00+03:00`) + hour * 3_600_000).toISOString();
    for (const at of [daysAgo(21, 11), daysAgo(21, 12)]) {
        const old = await haveOrder(shop, perfume);
        await rows(db.from("orders").update({ created_at: at }).eq("id", old.id).select("id"));
    }
    const page = await people.merchant(shop.owner);
    await home(page);
    await expect(page.getByTestId("goal-ask")).toBeVisible();
    await noWin(page);

    const today = baghdadDay(Date.now());
    for (let minute = 1; minute <= 4; minute++) {
        const order = await haveOrder(shop, perfume);
        await rows(db.from("orders").update({ created_at: `${today}T00:0${minute}:00+03:00` }).eq("id", order.id).select("id"));
    }
    await setGoal(shop, 10);
    await page.goto("/orders");
    await expect(page.getByTestId("win-day")).toContainText("أحسن يوم من بديت");
    await expect(page.getByTestId("win-day")).toContainText("قبله كان الرقم 2");
    await expect(page.getByTestId("goal-pill")).toHaveAttribute("title", "هدف اليوم: 4 من 10");
    // The hour waits its turn, and each is told once.
    await page.goto("/orders");
    await expect(page.getByTestId("win-hour")).toContainText("4 طلبات الساعة 12 بالليل");
    await page.goto("/orders");
    await noWin(page);

    await page.goto("/products");
    await expect(page.getByTestId("goal-mini")).toHaveAttribute("title", "هدف اليوم: 4 من 10");
    await page.getByTestId("goal-mini").click();
    const panel = page.getByTestId("goal-panel");
    await expect(panel.getByTestId("goal-band")).toContainText("باقيلك 6 طلبات");
    await panel.getByTestId("records-open").click();
    const shelf = page.getByTestId("records-dialog");
    await expect(shelf.getByTestId("record-hour")).toContainText("4");
    await expect(shelf.getByTestId("record-day")).toHaveAttribute("href", `/orders?from=${today}&to=${today}`);
    // It leads to another page, and none of the windows go along.
    await shelf.getByTestId("record-day").click();
    await expect(page).toHaveURL(/\/orders/);
    await expect(shelf).toHaveCount(0);
    await expect(panel).toHaveCount(0);
});

test("the Orders page keeps the goal in sight all the way down, and all of it is one press away", async ({ people }) => {
    test.setTimeout(90_000);
    const shop = await openPaidShop();
    const perfume = await addProduct(shop);
    for (let n = 1; n <= 8; n++) await haveOrder(shop, perfume);
    await setGoal(shop, 20);
    const page = await people.merchant(shop.owner);
    await page.goto("/orders");
    const pill = page.getByTestId("goal-pill");
    const float = page.getByTestId("goal-float");
    const ring = page.getByTestId("goal-mini");
    await expect(pill).toContainText("باقيلك 12 طلب");
    // One goal on the page, never two.
    await expect(float).toHaveCount(0);
    await expect(ring).toHaveCount(0);

    await page.mouse.move(700, 600);
    await page.mouse.wheel(0, 800);
    await expect(float).toContainText("باقيلك 12 طلب");
    // The ring left with the top bar.
    await expect(ring).not.toBeInViewport();
    await float.getByTestId("goal-pill").click();
    const panel = page.getByTestId("goal-panel");
    await expect(panel.getByTestId("goal-band")).toContainText("باقيلك 12 طلب");
    await panel.getByTestId("goal-change").click();
    await page.getByTestId("goal-input").fill("٣٠");
    await page.getByTestId("goal-save").click();
    await expect(panel.getByTestId("goal-band")).toContainText("باقيلك 22 طلب");
    await expect(float).toContainText("باقيلك 22 طلب");
    expect(await goalOf(shop)).toBe(30);
    // A press beside it closes it, and does nothing to the order lying there.
    await page.mouse.click(1300, 860);
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // A little way up the top bar comes back, with the goal in it.
    await page.mouse.wheel(0, -120);
    await expect(ring).toBeInViewport();
    await expect(ring).toHaveAttribute("title", "هدف اليوم: 8 من 30");
    await expect(float).toHaveCount(0);
    await page.mouse.wheel(0, -3000);
    await expect(ring).toHaveCount(0);
    await expect(pill).toContainText("باقيلك 22 طلب");
});

test("the Orders page asks a shop's managers for a goal, and shows it to its staff to read", async ({ people }) => {
    const shop = await openPaidShop();
    const employee = await hire(shop, "employee");
    await haveOrder(shop, await addProduct(shop));
    const [page, theirs] = [await people.merchant(shop.owner), await people.merchant(employee)];
    await theirs.goto("/orders");
    await expect(theirs.locator("[data-orders-header-count]")).toHaveText("1");
    await page.goto("/orders");
    const pill = page.getByTestId("goal-pill");
    await expect(pill).toContainText("شكد هدفك باليوم؟");
    await expect(theirs.getByTestId("goal-pill")).toHaveCount(0);

    await pill.click();
    await page.getByTestId("goal-panel").getByTestId("goal-pick-higher").click();
    await expect(pill).toContainText("باقيلك طلبين");
    expect(await goalOf(shop)).toBe(3);

    await theirs.reload();
    await theirs.getByTestId("goal-pill").click();
    const panel = theirs.getByTestId("goal-panel");
    await expect(panel.getByTestId("goal-band")).toContainText("باقيلك طلبين");
    await expect(panel.getByTestId("goal-change")).toHaveCount(0);
});

test("no other shop reads a shop's records", async () => {
    const [mine, theirs] = await Promise.all([openShop("متجري"), openShop("متجرهم")]);
    const employee = await hire(theirs, "employee");
    expect(await rows(employee.api.rpc("get_shop_records", { p_tenant_id: theirs.id }))).toMatchObject({ since: null, day: null });
    for (const api of [mine.owner.api, anonymous()]) {
        expect((await api.rpc("get_shop_records", { p_tenant_id: theirs.id })).error).not.toBeNull();
    }
});

test("a shop sets a goal for its month beside its day's, changes it, and takes it away", async ({ people }) => {
    const shop = await openPaidShop();
    await setGoal(shop, 5);
    await haveOrder(shop, await addProduct(shop));
    const page = await people.merchant(shop.owner);
    await home(page);
    const day = page.getByTestId("goal-band");
    const month = page.getByTestId("month-band");
    await day.getByTestId("goal-span-month").click();
    await page.getByTestId("month-ask").getByTestId("goal-pick-higher").click();
    await expect(month).toContainText("باقيلك 59 طلب");
    expect(await monthGoalOf(shop)).toEqual({ kind: "orders", amount: 60 });

    await month.getByTestId("goal-change").click();
    await page.getByTestId("goal-input").fill("٢٠٠");
    await page.getByTestId("goal-save").click();
    await expect(month).toContainText("باقيلك 199 طلب");
    // The day kept its own.
    await month.getByTestId("goal-span-day").click();
    await expect(day).toContainText("باقيلك 4 طلبات");
    expect(await goalOf(shop)).toBe(5);

    await day.getByTestId("goal-span-month").click();
    await month.getByTestId("goal-change").click();
    await page.getByTestId("goal-remove").click();
    await expect(day).toBeVisible();
    await expect.poll(() => monthGoalOf(shop)).toBeNull();
    expect(await goalOf(shop)).toBe(5);
});

test("a goal in sales says no amount until the eye is pressed, and is read only by people who may see the money", async ({ people }) => {
    const [shop, theirs] = await Promise.all([openPaidShop(), openShop("متجرهم")]);
    const employee = await hire(shop, "employee");
    // Its first days' Home has no money on it, and so no eye.
    await pastItsFirstDays(shop);
    await haveOrder(shop, await addProduct(shop), { status: "delivered" });
    await rows(shop.owner.api.from("store_month_goals").upsert({ tenant_id: shop.id, kind: "sales", amount: 100_000 }).select("tenant_id"));

    const page = await people.merchant(shop.owner);
    await home(page);
    const month = page.getByTestId("month-band");
    await expect(month).toContainText("وصلت 25% من هدفك");
    await expect(month).not.toContainText(/75,000|100 ألف/);
    await page.getByRole("button", { name: "إظهار الأرقام المالية" }).filter({ visible: true }).first().click();
    await expect(month).toContainText("باقيلك 75,000 د.ع");
    await expect(month).toContainText("من 100 ألف");

    for (const api of [employee.api, theirs.owner.api, anonymous()]) {
        expect((await api.from("store_month_goals").select("amount").eq("tenant_id", shop.id)).data ?? []).toHaveLength(0);
        expect((await api.from("store_month_goals").upsert({ tenant_id: shop.id, kind: "orders", amount: 1 })).error).not.toBeNull();
        await api.from("store_month_goals").delete().eq("tenant_id", shop.id);
    }
    expect(await monthGoalOf(shop)).toEqual({ kind: "sales", amount: 100_000 });
});

test("a shop grows with its delivered orders: a new stage is told once, to its managers, and makes a picture", async ({ people }) => {
    test.setTimeout(120_000);
    const [shop, theirs] = await Promise.all([openPaidShop(), openShop("متجرهم")]);
    const perfume = await addProduct(shop, { stock: 100 });
    for (let n = 1; n <= 24; n++) await haveOrder(shop, perfume, { status: "delivered" });
    const page = await people.merchant(shop.owner);
    await home(page);
    await expect(page.getByTestId("stage-chip")).toContainText("باقيلك طلب واحد وتصير عربانة");
    const moment = page.getByTestId("stage-moment");

    await haveOrder(shop, perfume, { status: "delivered" });
    await home(page);
    await expect(moment).toContainText("صارت عندك عربانة");
    await moment.getByTestId("stage-story").click();
    const [picture] = await Promise.all([page.waitForEvent("download"), page.getByTestId("story-shop-get").click()]);
    expect(picture.suggestedFilename()).toBe("story-shop.png");
    // Width and height stand at the same place in every png.
    const file = await readFile(await picture.path());
    expect([file.readUInt32BE(16), file.readUInt32BE(20)]).toEqual([1080, 1920]);

    const helper = await people.merchant(await hire(shop, "employee"));
    await Promise.all([home(page), home(helper)]);
    await page.waitForTimeout(4_000);
    for (const seen of [page, helper]) {
        await expect(seen.getByTestId("stage-chip")).toContainText("عربانة");
        await expect(seen.getByTestId("stage-moment")).toHaveCount(0);
    }
    await page.getByTestId("stage-chip").click();
    await expect(page.getByTestId("road-dialog")).toContainText("25 طلب وصل لزباينك");
    await expect(page.getByTestId("road-dialog")).toContainText("باقيلك 75 طلب وتصير دكان");

    for (const api of [theirs.owner.api, anonymous()]) {
        expect((await api.rpc("get_shop_road", { p_tenant_id: shop.id })).error).not.toBeNull();
        expect((await api.from("store_stages").select("stage").eq("tenant_id", shop.id)).data ?? []).toHaveLength(0);
    }
});
