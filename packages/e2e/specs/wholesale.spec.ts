import type { Page } from "@playwright/test";
import { db, rows } from "../src/backend";
import { addProduct, hire, openPaidShop, type Product, type Shop } from "../src/shop";
import { expect, test, type } from "../src/test";
import { addBuyer, haveList, havePayment, sellWholesale } from "../src/wholesale";

/** A shop that sells wholesale, with one good: 40,000 in its store, 12,000 to buy, 60 on the shelf. Half price is 20,000. */
async function openWholesaler(): Promise<{ shop: Shop; good: Product }> {
    const shop = await openPaidShop();
    await sellWholesale(shop);
    const good = await addProduct(shop, { name: "عطر ويفر", price: 40_000, stock: 60 });
    await rows(db.from("products").update({ cost: 12_000 }).eq("id", good.id).select("id"));
    return { shop, good };
}

const onShelf = async (good: Product): Promise<number> => (await rows(db.from("products").select("stock_quantity").eq("id", good.id).single())).stock_quantity;
/** What the page of a shop says it owes. */
const owes = (page: Page) => page.locator("main section").filter({ hasText: /^(عليه|حسابه)/ }).first();
const window = (page: Page) => page.getByRole("dialog");
const press = (page: Page, name: string | RegExp) => window(page).getByRole("button", { name, exact: typeof name === "string" }).click();

test("a new shop with an old debt takes three dozens and pays half", async ({ people }) => {
    const { shop, good } = await openWholesaler();
    const page = await people.merchant(shop.owner);
    await page.goto("/wholesale/shops");
    await page.getByRole("button", { name: "ضيف محل", exact: true }).click();
    await type(window(page).getByRole("textbox", { name: "اسم المحل" }), "محل النور");
    await type(window(page).getByRole("textbox", { name: "عليه من قبل؟" }), "100000");
    await press(page, "ضيف المحل");
    await expect(page).toHaveURL(/\/wholesale\/shops\/[0-9a-f-]{36}$/);
    await expect(owes(page)).toContainText("100,000");

    await page.getByRole("button", { name: "قائمة جديدة" }).click();
    for (let dozen = 0; dozen < 3; dozen++) await press(page, "درزن أكثر من عطر ويفر");
    // Three dozens make the piece 500 cheaper by themselves: 36 x 19,500.
    await expect(window(page)).toContainText("702,000");
    await press(page, "نصها");
    await expect(window(page)).toContainText("451,000");
    await press(page, "احفظ القائمة");
    await expect(window(page)).toContainText("انحفظت القائمة");
    await expect(window(page)).toContainText(/الواصل\s*351,000/);
    await expect(window(page)).toContainText(/الباقي\s*451,000/);
    expect(await onShelf(good)).toBe(24);

    await window(page).getByRole("link", { name: "افتح حساب المحل" }).click();
    await expect(owes(page)).toContainText("451,000");
    await page.goto("/wholesale/money");
    await expect(page.locator("main")).toContainText(/دخلك الليلة\s*351,000/);
    await page.goto("/finances");
    await expect(page.getByTestId("finance-wholesale")).toContainText(/702,000/);
});

test("a payment written on the wrong shop goes to the right one, and back", async ({ people }) => {
    const { shop, good } = await openWholesaler();
    const [noor, dijla] = [await addBuyer(shop, { name: "محل النور" }), await addBuyer(shop, { name: "مركز دجلة" })];
    for (const buyer of [noor, dijla]) await haveList(shop, buyer, [{ good, qty: 12, price: 20_000 }]);
    await havePayment(shop, noor, 90_000);

    const page = await people.merchant(shop.owner);
    await page.goto(`/wholesale/shops/${noor.id}`);
    await expect(owes(page)).toContainText("150,000");
    await page.getByRole("button", { name: /دفعة.*كاش/ }).click();
    await page.getByRole("button", { name: "غلط؟ صلّحها" }).click();
    await press(page, /مركز دجلة/);
    await press(page, "انقلها");
    await expect(window(page)).toContainText("تصلّحت");
    await expect(window(page)).toContainText(/حساب محل النور هسه\s*240,000/);
    const balances = async () => {
        const read: { shops: { name: string; balance: number }[] } = await rows(shop.owner.api.rpc("wholesale_home", { p_tenant_id: shop.id }));
        return Object.fromEntries(read.shops.map((s) => [s.name, s.balance]));
    };
    expect(await balances()).toEqual({ "محل النور": 240_000, "مركز دجلة": 150_000 });
    await press(page, "رجّعها مثل ما جانت");
    await expect(owes(page)).toContainText("150,000");
    expect(await balances()).toEqual({ "محل النور": 150_000, "مركز دجلة": 240_000 });
});

test("goods come back, and a cancelled list gives everything back, with a way out of both", async ({ people }) => {
    const { shop, good } = await openWholesaler();
    const noor = await addBuyer(shop, { name: "محل النور" });
    await haveList(shop, noor, [{ good, qty: 12, price: 20_000 }], { off: 24_000 });
    expect(await onShelf(good)).toBe(48);

    const page = await people.merchant(shop.owner);
    await page.goto(`/wholesale/shops/${noor.id}`);
    await page.getByRole("button", { name: "رجّع بضاعة", exact: true }).click();
    for (let piece = 0; piece < 3; piece++) await press(page, "قطعة أكثر من عطر ويفر");
    await press(page, "رجّعها");
    // Three pieces of twelve: 60,000, less their share of the discount.
    await expect(owes(page)).toContainText("162,000");
    expect(await onShelf(good)).toBe(51);

    // The list is locked until the return is taken back.
    await page.getByRole("button", { name: /^قائمة 1/ }).first().click();
    await expect(page.locator("main")).toContainText("الغي الرجعة أول");
    await page.getByRole("button", { name: /رجعت بضاعة/ }).first().click();
    await page.getByRole("button", { name: "غلط؟ الغيها" }).click();
    await expect(owes(page)).toContainText("216,000");
    expect(await onShelf(good)).toBe(48);

    await page.getByRole("button", { name: /^قائمة 1/ }).first().click();
    await page.getByRole("button", { name: "الغيها", exact: true }).click();
    await expect(owes(page)).toContainText("صافي");
    expect(await onShelf(good)).toBe(60);
    await page.getByRole("button", { name: "رجّع القائمة" }).click();
    await expect(owes(page)).toContainText("216,000");
    expect(await onShelf(good)).toBe(48);
});

test("a price under its cost is asked about once, and a list left open waits", async ({ people }) => {
    const { shop, good } = await openWholesaler();
    const noor = await addBuyer(shop, { name: "محل النور" });
    const page = await people.merchant(shop.owner);
    await page.goto(`/wholesale/shops/${noor.id}`);
    await page.getByRole("button", { name: "قائمة جديدة" }).click();
    await press(page, "درزن أكثر من عطر ويفر");
    await press(page, "غيّر سعر عطر ويفر");
    await type(window(page).getByRole("textbox", { name: "غيّر سعر عطر ويفر" }), "11000");
    await page.keyboard.press("Enter");
    await press(page, "احفظ القائمة");
    await expect(window(page)).toContainText("عطر ويفر بـ 11,000، وكلفته عليك 12,000. السعر صحيح؟");
    await press(page, "رجّع السعر العادي");
    await expect(window(page)).toContainText("240,000");

    // Closed by mistake, on another day: it is where it was left.
    await page.keyboard.press("Escape");
    await expect(window(page)).toHaveCount(0);
    await page.reload();
    await page.getByRole("button", { name: "قائمة جديدة" }).click();
    await expect(window(page)).toContainText("مثل ما تركتها");
    await expect(window(page)).toContainText("240,000");

    await press(page, "غيّر سعر عطر ويفر");
    await type(window(page).getByRole("textbox", { name: "غيّر سعر عطر ويفر" }), "11000");
    await page.keyboard.press("Enter");
    await press(page, "احفظ القائمة");
    await press(page, "إي، احفظها هيج");
    await expect(window(page)).toContainText("انحفظت القائمة");
    await expect(window(page)).toContainText("132,000");
    // The price written by hand stays with this shop, on its next list.
    await window(page).getByRole("link", { name: "افتح حساب المحل" }).click();
    await page.getByRole("button", { name: "قائمة جديدة" }).click();
    await expect(window(page).getByRole("button", { name: "غيّر سعر عطر ويفر" })).toContainText("11,000");
});

test("money is taken on a phone", async ({ people }) => {
    const { shop, good } = await openWholesaler();
    const noor = await addBuyer(shop, { name: "محل النور" });
    await haveList(shop, noor, [{ good, qty: 12, price: 20_000 }]);
    const page = await people.merchantOnPhone(shop.owner);
    await page.goto(`/wholesale/shops/${noor.id}`);
    // The first time on a phone, the app says that the store is ready.
    await page.getByRole("button", { name: "افتح التطبيق" }).click();
    await page.getByRole("button", { name: "استلم دفعة" }).click();
    await press(page, "كل اللي عليه");
    await press(page, "استلمت الفلوس");
    await expect(window(page)).toContainText("انحفظت الدفعة");
    await expect(window(page)).toContainText("حسابك صافي");
    await window(page).getByRole("link", { name: "افتح حساب المحل" }).click();
    await expect(owes(page)).toContainText("صافي");
});

test("a shop without wholesale never meets it, and an employee does not read the accounts", async ({ people }) => {
    const plain = await openPaidShop();
    const page = await people.merchant(plain.owner);
    await page.goto("/finances");
    await expect(page.getByRole("heading", { name: "حساب الربح" })).toBeVisible();
    await expect(page.getByTestId("finance-wholesale")).toHaveCount(0);
    await expect(page.locator('a[href^="/wholesale"]')).toHaveCount(0);
    await page.goto("/wholesale/shops");
    await expect(page.getByRole("button", { name: "محل جديد" })).toHaveCount(0);

    const { shop, good } = await openWholesaler();
    const noor = await addBuyer(shop, { name: "محل النور" });
    await haveList(shop, noor, [{ good, qty: 12, price: 20_000 }]);
    const person = await hire(shop, "employee");
    for (const table of ["wholesale_shops", "wholesale_moves", "wholesale_lines"]) {
        const seen = await person.api.from(table).select("*", { count: "exact", head: true }).eq("tenant_id", shop.id);
        expect(seen.count ?? 0, table).toBe(0);
    }
    expect((await person.api.rpc("wholesale_home", { p_tenant_id: shop.id })).error).not.toBeNull();
    expect((await plain.owner.api.rpc("wholesale_home", { p_tenant_id: shop.id })).error).not.toBeNull();
});
