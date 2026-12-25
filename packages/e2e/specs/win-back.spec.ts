import type { Page } from "@playwright/test";
import { db, rows } from "../src/backend";
import { addProduct, openPaidShop, openShop, uniquePhone, type Product, type Shop } from "../src/shop";
import { expect, test } from "../src/test";

const DAY = 86_400_000;

/** A customer whose one delivered order (or more) was `days` ago. Their number, as the desk writes it. */
async function quietCustomer(shop: Shop, product: Product, customer: string, days: number, orders = 1): Promise<string> {
    const phone = uniquePhone();
    for (let n = 0; n < orders; n++) {
        const made: { id: string } = await rows(
            shop.owner.api.rpc("create_order_atomic", {
                _order_data: {
                    customer_name: customer, phone, city: "بغداد", governorate_code: "BG", address_details: "الكرادة، شارع 62",
                    items: [{ product_id: product.id, name: product.name, price: product.price, quantity: 1 }],
                    price: product.price, delivery_fee: 5_000, status: "completed", source: "manual",
                },
                _tenant_id: shop.id,
            }),
        );
        await rows(db.from("orders").update({ created_at: new Date(Date.now() - (days + n * 40) * DAY).toISOString() }).eq("id", made.id).select("id"));
    }
    return phone.slice(1);
}

/** Live does this every few minutes. */
async function refreshCustomers(): Promise<void> {
    expect((await db.rpc("e2e_refresh_customers")).error).toBeNull();
}

/** Every wa.me address the page opens, instead of a real tab. */
async function catchChats(page: Page): Promise<() => Promise<URL[]>> {
    await page.addInitScript(() => {
        const opened: string[] = [];
        Object.assign(window, { openedChats: opened });
        window.open = (url) => { opened.push(String(url)); return window; };
    });
    return async () => (await page.evaluate(() => (window as unknown as { openedChats: string[] }).openedChats)).map((url) => new URL(url));
}

const person = (page: Page, phone: string) => page.locator(`[data-win-back-person="${phone}"]`);
const count = (page: Page) => page.locator("[data-win-back-count]");
const message = (page: Page) => page.locator("[data-win-back-message]");

test("the desk opens each customer's chat with their own message, and remembers it", async ({ people }) => {
    const shop = await openPaidShop();
    const perfume = await addProduct(shop, { name: "عطر الورد", stock: 10 });
    const soldOut = await addProduct(shop, { name: "عود ملكي", stock: 5 });
    const twice = await quietCustomer(shop, perfume, "أحمد كريم", 125, 2);
    const once = await quietCustomer(shop, soldOut, "زينب علي", 70);
    const recent = await quietCustomer(shop, perfume, "نور حسن", 20);
    await rows(db.from("products").update({ stock_quantity: 0, reserved_quantity: 0 }).eq("id", soldOut.id).select("id"));
    await refreshCustomers();

    const page = await people.merchant(shop.owner);
    const chats = await catchChats(page);
    await page.goto("/customers/win-back");

    // Bought twice first; nobody who ordered three weeks ago.
    await expect(page.locator("[data-win-back-person]")).toHaveCount(2);
    await expect(page.locator("[data-win-back-person]").first()).toHaveAttribute("data-win-back-person", twice);
    await expect(person(page, recent)).toHaveCount(0);
    await expect(count(page)).toHaveText("0 / 2");
    await expect(message(page)).toContainText("هلا أحمد");
    await expect(message(page)).toContainText("آخر مرة أخذت عطر الورد قبل 4 أشهر");
    await expect(message(page)).toContainText("اكتب «وقف»");

    await page.getByRole("button", { name: "افتح واتساب ودز" }).click();
    const [chat] = await chats();
    expect(chat.origin + chat.pathname).toBe(`https://wa.me/964${twice}`);
    expect(chat.searchParams.get("text")).toContain("هلا أحمد");

    // The next one waits already, and a sold out product is not offered.
    await expect(count(page)).toHaveText("1 / 2");
    await expect(message(page)).toContainText("هلا زينب");
    await expect(message(page)).not.toContainText("عود ملكي");

    // It is remembered for the whole team, and can be taken back.
    await page.reload();
    await expect(count(page)).toHaveText("1 / 2");
    await person(page, twice).click();
    await page.getByRole("button", { name: "ما دزيتها، رجّعه للقائمة" }).click();
    await expect(count(page)).toHaveText("0 / 2");

    // Never again.
    await person(page, once).click();
    await page.getByRole("button", { name: "لا تدزله بعد" }).click();
    await expect(person(page, once)).toHaveCount(0);
    await page.reload();
    await expect(person(page, twice)).toBeVisible();
    await expect(person(page, once)).toHaveCount(0);

    await page.getByRole("button", { name: "افتح واتساب ودز" }).click();
    await expect(page.getByText("خلصت قائمة اليوم")).toBeVisible();
});

test("the shop writes its own message, and an order after it counts as coming back", async ({ people }) => {
    const shop = await openPaidShop();
    const perfume = await addProduct(shop, { stock: 10 });
    const phone = await quietCustomer(shop, perfume, "حسين كاظم", 90);
    await refreshCustomers();

    const page = await people.merchant(shop.owner);
    await catchChats(page);
    await page.goto("/customers/win-back");
    await page.getByRole("button", { name: "غيّر الرسالة" }).click();
    await page.getByRole("textbox", { name: "رسالة متجرك" }).fill("اشتقنالك ");
    await page.getByRole("button", { name: "اسم الزبون" }).click();
    await page.getByRole("button", { name: "احفظ الرسالة" }).click();
    await expect(message(page)).toContainText("اشتقنالك حسين");
    await expect(message(page)).toContainText("اكتب «وقف»");
    await page.getByRole("button", { name: "افتح واتساب ودز" }).click();
    await expect(page.getByText("خلصت قائمة اليوم")).toBeVisible();

    // The page moves on before the mark is saved.
    await expect.poll(async () => (await rows(db.from("win_back_messages").select("id").eq("tenant_id", shop.id).returns<unknown[]>())).length).toBe(1);
    await rows(db.from("win_back_messages").update({ created_at: new Date(Date.now() - 3 * DAY).toISOString() }).eq("tenant_id", shop.id).select("id"));
    await rows(
        shop.owner.api.rpc("create_order_atomic", {
            _order_data: {
                customer_name: "حسين كاظم", phone: `0${phone}`, city: "بغداد", governorate_code: "BG", address_details: "الكرادة",
                items: [{ product_id: perfume.id, name: perfume.name, price: 25_000, quantity: 1 }], price: 25_000, delivery_fee: 5_000, status: "new", source: "manual",
            },
            _tenant_id: shop.id,
        }),
    );
    await page.reload();
    await expect(page.locator("[data-win-back-returned]")).toHaveText("1");
    await expect(page.getByText("ما عندك زبون منقطع")).toBeVisible();
});

test("a customer who writes «وقف» days later is stopped, left out of group messages, and can be let back", async ({ people }) => {
    const shop = await openPaidShop();
    const perfume = await addProduct(shop, { stock: 10 });
    const stopped = await quietCustomer(shop, perfume, "سارة محمد", 90);
    const other = await quietCustomer(shop, perfume, "كرار جواد", 80);
    await refreshCustomers();
    await rows(db.from("win_back_messages").insert({ tenant_id: shop.id, customer_phone: stopped, action: "opened", created_at: new Date(Date.now() - 5 * DAY).toISOString() }).select("id"));

    const page = await people.merchant(shop.owner);
    await page.goto("/customers/win-back");
    await expect(person(page, other)).toBeVisible();
    await page.getByRole("button", { name: "زبون كتبلك «وقف»؟" }).click();
    const row = page.locator(`[data-win-back-contact="${stopped}"]`);
    await expect(row).toContainText("سارة محمد");
    await page.getByRole("textbox", { name: "اسم الزبون أو رقمه" }).fill("ساره");
    await row.getByRole("button", { name: "لا تدزله بعد" }).click();
    await expect(page.getByText("ما ندزلهم (1)")).toBeVisible();

    await page.goto("/customers");
    const boxes = page.getByLabel("تحديد", { exact: true });
    await expect(boxes).toHaveCount(2);
    for (const box of await boxes.all()) await box.click();
    await page.getByRole("button", { name: "رسالة واتساب" }).click();
    await expect(page.getByText("طلّعنا زبون طلب نوقف الرسائل")).toBeVisible();

    await page.goto("/customers/win-back");
    await page.getByRole("button", { name: "زبون كتبلك «وقف»؟" }).click();
    await row.getByRole("button", { name: "رجّعه" }).click();
    await expect(row.getByRole("button", { name: "لا تدزله بعد" })).toBeVisible();
});

test("one shop cannot read or mark another shop's customers", async () => {
    const [mine, theirs] = await Promise.all([openShop(), openShop()]);
    const product = await addProduct(theirs);
    const phone = await quietCustomer(theirs, product, "علي حسن", 90);
    await refreshCustomers();
    const seen: { people: unknown[] } = await rows(mine.owner.api.rpc("win_back_today"));
    expect(seen.people).toEqual([]);
    expect((await mine.owner.api.rpc("win_back_mark", { p_phone: phone, p_action: "stop" })).error?.message).toBe("customer not found");
    expect((await mine.owner.api.from("win_back_messages").select("id")).error).not.toBeNull();
});
