import type { Page } from "@playwright/test";
import { db, rows } from "../src/backend";
import { addProduct, hire, openPaidShop, type Product, type Shop } from "../src/shop";
import { expect, test, type } from "../src/test";
import { addBuyer, haveBill, haveCash, haveList, havePayment, haveRate, openLink, sellWholesale } from "../src/wholesale";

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

test("a pasted message fills the list, and what was not clear is asked before it is saved", async ({ people }) => {
    const { shop, good } = await openWholesaler();
    const oud = await addProduct(shop, { name: "عود ملكي", price: 50_000, stock: 5 });
    const noor = await addBuyer(shop, { name: "محل النور" });
    const page = await people.merchant(shop.owner);
    // What Gemini makes of the message: no Gemini answers here.
    await page.route("**/api/wholesale/read-list", (route) => route.fulfill({ json: { success: true, data: { shop: "", lines: [
        { key: good.id, said: "4 ويفر", count: 4, unit: null, sure: true },
        { key: oud.id, said: "درزن عود", count: 1, unit: "dozen", sure: true },
        { key: null, said: "درزن مسك", count: 1, unit: "dozen", sure: false },
    ] } } }));
    await page.goto(`/wholesale/shops/${noor.id}`);
    await page.getByRole("button", { name: "قائمة جديدة" }).click();
    await press(page, "الصق رسالته");
    await type(window(page).getByRole("textbox", { name: "الصق رسالة المحل هنا" }), "هلا، اريد 4 ويفر ودرزن عود ودرزن مسك");
    await press(page, "اقراها");
    const read = window(page).getByRole("region", { name: "شنو انقرا من القائمة" });
    await expect(read).toContainText("انكتبت صنفين");
    await expect(read).toContainText("درزن عود: عندك بس 5 قطع");
    await expect(read).toContainText("ما لكينا عندك: درزن مسك");
    // Four of what? Dozens until the merchant says pieces.
    await expect(window(page)).toContainText("«4 ويفر». درازن لو قطع؟");
    await press(page, "احفظ القائمة");
    await expect(window(page)).toContainText("نحفظه هيج؟");
    await press(page, "خل أشوفها");
    await press(page, "4 قطع");
    await expect(window(page)).not.toContainText("درازن لو قطع؟");
    // 4 x 20,000 and 5 x 25,000.
    await expect(window(page)).toContainText("205,000");
    await press(page, "احفظ القائمة");
    await expect(window(page)).toContainText("انحفظت القائمة");
    expect([await onShelf(good), await onShelf(oud)]).toEqual([56, 0]);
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

test("goods left on trial are owed only once they are counted as sold", async ({ people }) => {
    const { shop, good } = await openWholesaler();
    const noor = await addBuyer(shop, { name: "محل النور" });
    const page = await people.merchant(shop.owner);
    await page.goto(`/wholesale/shops/${noor.id}`);
    await page.getByRole("button", { name: "قائمة جديدة" }).click();
    await press(page, "درزن أكثر من عطر ويفر");
    await window(page).getByRole("switch", { name: "بضاعة تصريف" }).click();
    await press(page, "احفظ القائمة");
    await expect(window(page)).toContainText("البضاعة انكتبت عنده، والحساب ما تغيّر");
    expect(await onShelf(good)).toBe(48);
    await window(page).getByRole("link", { name: "افتح حساب المحل" }).click();
    await expect(owes(page)).toContainText("صافي");
    await expect(owes(page)).toContainText(/بضاعتك عنده تصريف\s*240,000/);

    // Five of twelve still stand there, so seven were sold.
    await page.getByRole("button", { name: "اجرد اللي عنده" }).click();
    await type(window(page).getByRole("textbox", { name: "الباقي من عطر ويفر" }), "5");
    await expect(window(page)).toContainText("انباع 7");
    await press(page, "احفظ الجرد");
    await expect(window(page)).toContainText("انباع 7 قطع، وانضافت 140,000 على حسابه");
    await window(page).getByRole("link", { name: "افتح حساب المحل" }).click();
    await expect(owes(page)).toContainText("140,000");
    await expect(owes(page)).toContainText(/بضاعتك عنده تصريف\s*100,000/);
    expect(await onShelf(good)).toBe(48);

    // Nothing more sold, and the rest comes home.
    await page.getByRole("button", { name: "اجرد اللي عنده" }).click();
    await press(page, "كله بعده");
    await window(page).getByRole("switch", { name: "رجّع الباقي لمخزنك" }).click();
    await press(page, "احفظ الجرد");
    await expect(window(page)).toHaveCount(0);
    await expect(page.getByText("رجعت البضاعة لمخزنك", { exact: true })).toBeVisible();
    await expect(owes(page)).toContainText("140,000");
    await expect(owes(page)).not.toContainText("تصريف");
    expect(await onShelf(good)).toBe(53);
});

test("a new dollar shows every price before it moves, and leaves the debts alone", async ({ people }) => {
    const { shop, good } = await openWholesaler();
    await haveRate(shop, 1_450);
    const noor = await addBuyer(shop, { name: "محل النور" });
    await haveList(shop, noor, [{ good, qty: 12, price: 20_000 }]);

    const page = await people.merchant(shop.owner);
    await page.goto("/wholesale/goods");
    await page.getByRole("button", { name: "الدولار اليوم 1,450" }).click();
    await type(window(page).getByRole("textbox", { name: "الدولار اليوم" }), "152000");
    await expect(window(page)).toContainText("المية دولار بـ 152,000، صعدت 7,000");
    // Its cost, its price before and after, and what a piece earns.
    await expect(window(page)).toContainText(/عطر ويفر\D*12,580\s*20,000\s*21,000\s*8,420/);
    await press(page, "احفظ وعدّل سعر واحد");
    await expect(page.getByRole("button", { name: "الدولار اليوم 1,520" })).toBeVisible();

    await page.goto(`/wholesale/shops/${noor.id}`);
    await expect(owes(page)).toContainText("240,000");
    await page.getByRole("button", { name: "قائمة جديدة" }).click();
    await expect(window(page).getByRole("button", { name: "غيّر سعر عطر ويفر" })).toContainText("21,000");
});

test("a shop orders by itself from its own link, until the link is closed", async ({ people }) => {
    const { shop, good } = await openWholesaler();
    const noor = await addBuyer(shop, { name: "محل النور", phone: "07700000000" });
    const page = await people.merchant(shop.owner);
    await page.goto(`/wholesale/shops/${noor.id}`);
    await page.getByRole("button", { name: "سوّيله رابط" }).click();
    const address = `http://${await page.getByRole("button", { name: /\/w\/[0-9a-f]{24}$/ }).innerText()}`;

    const phone = await people.shopper();
    // The page tells the merchant it was opened, unless a robot opened it, as this browser says it is.
    await phone.setExtraHTTPHeaders({ "user-agent": "Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Mobile Safari/537.36" });
    await phone.goto(address);
    await expect(phone.getByRole("heading", { name: "عطر ويفر" })).toBeVisible();
    // Its cost and the price in the store are nobody's business here.
    expect(await phone.content()).not.toMatch(/\b(12|40),?000\b/);
    await phone.getByRole("button", { name: "ضيف درزن عطر ويفر" }).click();
    await phone.getByRole("button", { name: "زيد درزن عطر ويفر" }).click();
    await expect(phone.locator("body")).toContainText("يصير عليك 480,000");
    await phone.getByRole("button", { name: "دز القائمة" }).click();
    await phone.getByRole("textbox", { name: "تريد تكلنا شي؟" }).fill("باجر الصبح");
    await phone.getByRole("button", { name: "دزها هسه" }).click();
    await expect(phone.getByRole("status")).toContainText("وصلتنا قائمتك");
    expect(await onShelf(good)).toBe(60);

    await page.goto("/wholesale/lists");
    await expect(page.locator("main")).toContainText("باجر الصبح");
    await page.getByRole("button", { name: "اقبلها" }).click();
    await expect(page.getByText("انقبلت، وصارت قائمة 1001", { exact: true })).toBeVisible();
    expect(await onShelf(good)).toBe(36);
    await phone.goto(`${address}?see=account`);
    await expect(phone.locator("body")).toContainText(/باقي عليك\s*480,000/);

    await page.goto(`/wholesale/shops/${noor.id}`);
    await expect(page.locator("main")).toContainText("آخر مرة فتحه اليوم");
    await page.getByRole("button", { name: "سد الرابط" }).click();
    await expect(page.getByText("انسد رابط محل النور", { exact: true })).toBeVisible();
    await phone.goto(address);
    await expect(phone.locator("body")).toContainText("هذا الرابط ما يفتح");
    await expect(phone.locator("body")).not.toContainText("480,000");
});

/** What the merchant's WhatsApp is opened with. */
async function toldBy(page: Page, act: () => Promise<unknown>): Promise<string> {
    const chat = page.context().waitForEvent("request", (request) => request.url().startsWith("https://wa.me/"));
    await act();
    return new URL((await chat).url()).searchParams.get("text") ?? "";
}

test("the shutter covers the prices on a shop's page until the merchant lifts it", async ({ people }) => {
    const { shop } = await openWholesaler();
    const link = await openLink(shop, await addBuyer(shop, { name: "محل النور" }));
    const phone = await people.shopper();
    await phone.goto(link.url);
    await expect(phone.getByRole("heading", { name: "عطر ويفر" })).toBeVisible();

    const page = await people.merchant(shop.owner);
    await page.goto("/wholesale/goods");
    await page.getByRole("button", { name: "نزّل الكبنك" }).click();
    await press(page, "ساعتين");
    await press(page, "نزّل الكبنك");
    await expect(page.locator("main")).toContainText("الكبنك نازل");
    await phone.reload();
    await expect(phone.getByRole("heading", { name: "نعدّل الأسعار" })).toBeVisible();
    expect(await phone.content()).not.toMatch(/\b20,?000\b/);

    await page.getByRole("button", { name: "ارفع الكبنك" }).click();
    await expect(page.locator("main")).not.toContainText("الكبنك نازل");
    await phone.reload();
    await expect(phone.getByRole("heading", { name: "عطر ويفر" })).toBeVisible();
});

test("a debt is split over some weeks, and the shop says yes from its own page", async ({ people }) => {
    const { shop } = await openWholesaler();
    const noor = await addBuyer(shop, { name: "محل النور", phone: "07700000000", owes: 800_000, since: 60 });
    const link = await openLink(shop, noor);
    const page = await people.merchant(shop.owner);
    await page.goto(`/wholesale/shops/${noor.id}`);
    await page.getByRole("button", { name: "قسّم الدين" }).click();
    await expect(window(page)).toContainText("8 أسابيع");
    const told = await toldBy(page, () => press(page, "احفظه ودزه إله"));
    expect(told).toContain("100,000");
    expect(told).toContain(link.code);
    await expect(page.locator("main")).toContainText("بعده ما وافق");

    const phone = await people.shopper();
    await phone.goto(`${link.url}?see=account`);
    await phone.getByRole("button", { name: "إي، موافق" }).click();
    await expect(phone.locator("body")).toContainText("اتفقنا على هالأقساط");

    await page.reload();
    await expect(page.locator("main")).toContainText("وافق من رابطه");
    await expect(owes(page)).toContainText("800,000");
    // One step is what he is asked to write down.
    await page.getByRole("button", { name: "استلم دفعة" }).first().click();
    await expect(window(page).getByRole("textbox").first()).toHaveValue("100,000");
    await press(page, "استلمت الفلوس");
    await window(page).getByRole("link", { name: "افتح حساب المحل" }).click();
    await expect(owes(page)).toContainText("700,000");
});

test("new goods go to the shops that buy that kind, each at its own price", async ({ people }) => {
    const { shop, good } = await openWholesaler();
    await addProduct(shop, { name: "عود ملكي", price: 50_000, stock: 5 });
    const [noor, dijla] = [await addBuyer(shop, { name: "محل النور", phone: "07700000000", big: true }), await addBuyer(shop, { name: "مركز دجلة" })];
    await haveList(shop, noor, [{ good, qty: 12, price: 19_000 }], { daysAgo: 30 });

    const page = await people.merchant(shop.owner);
    await page.goto("/wholesale/goods");
    await page.getByRole("button", { name: "وصلت بضاعة" }).click();
    await press(page, /عطر ويفر/);
    await expect(window(page).getByRole("checkbox", { name: /محل النور/ })).toBeChecked();
    await expect(window(page).getByRole("checkbox", { name: /مركز دجلة/ })).not.toBeChecked();
    await press(page, "جهّز الرسائل");
    const told = await toldBy(page, () => press(page, "دزها"));
    expect(told).toContain("عطر ويفر: 19,000");
    await expect(window(page)).toContainText("اندزت لكلهم");

    const phone = await people.shopper();
    const address = told.match(/https?:\/\/\S+/)?.[0];
    if (!address) throw new Error("the message has no link");
    await phone.goto(address);
    await expect(phone.getByRole("heading", { name: "وصل جديد" })).toBeVisible();
    expect((await shop.owner.api.rpc("wholesale_account", { p_tenant_id: shop.id, p_shop_id: dijla.id })).data.shop.link).toBe("none");
});

test("the money page shows what the dollar took from the debts", async ({ people }) => {
    const { shop, good } = await openWholesaler();
    await haveRate(shop, 1_450, { daysAgo: 60 });
    const noor = await addBuyer(shop, { name: "محل النور" });
    await haveList(shop, noor, [{ good, qty: 36, price: 20_000 }], { daysAgo: 30 });
    const page = await people.merchant(shop.owner);
    await page.goto("/wholesale/money");
    await expect(page.locator("main")).toContainText("الدولار ما تغير");

    await haveRate(shop, 1_595, { from: 1_450 });
    await page.reload();
    // The cost went up with the dollar, so a carton of it is 475,200 now: 720,000 buys 1.5 of them.
    const card = page.locator("main section").filter({ hasText: "إلك برّه" });
    await expect(card).toContainText(/إلك برّه\s*720,000/);
    await expect(card).toContainText(/تشتريلك\s*1\.5 كارتون/);
    await expect(card).toContainText("72,000");
    await expect(card.getByRole("link", { name: /محل النور/ })).toBeVisible();
});

test("the supplier's bill becomes stock, each piece at what it cost to bring it", async ({ people }) => {
    const { shop, good } = await openWholesaler();
    await haveRate(shop, 1_450);
    const page = await people.merchant(shop.owner);
    await page.goto("/wholesale/goods");
    await page.getByRole("button", { name: "فاتورة مورد" }).click();
    const search = window(page).getByRole("textbox", { name: "أو اكتب اسم البضاعة" });
    await search.click();
    await press(page, /عطر ويفر/);
    await type(window(page).getByRole("textbox", { name: "عدد عطر ويفر" }), "60");
    await type(window(page).getByRole("textbox", { name: "سعر القطعة من عطر ويفر" }), "10");
    await type(search, "بخور دبي");
    await press(page, "بضاعة جديدة: بخور دبي");
    await type(window(page).getByRole("textbox", { name: "عدد بخور دبي" }), "20");
    await type(window(page).getByRole("textbox", { name: "سعر القطعة من بخور دبي" }), "20");
    await type(window(page).getByRole("textbox", { name: "من يا مورد؟" }), "شركة الروائح");
    await type(window(page).getByRole("textbox", { name: "الشحن" }), "100");
    await type(window(page).getByRole("textbox", { name: "الكمرك" }), "5");
    // 600 + 400 dollars, 5% customs, 100 shipping by value: a dollar of goods costs 1.15 at the door.
    await expect(window(page)).toContainText("16,675");
    await expect(window(page)).toContainText("33,350");
    await press(page, "دخّلها للمخزن");
    await expect(window(page)).toContainText(/دخلت للمخزن/);

    expect(await onShelf(good)).toBe(120);
    // 60 stood there at 12,000 and 60 came at 16,675.
    expect((await rows(db.from("products").select("cost").eq("id", good.id).single())).cost).toBe(14_338);
    const made = await rows(db.from("products").select("status, is_visible, stock_quantity, cost").eq("tenant_id", shop.id).eq("name", "بخور دبي").single());
    expect(made).toEqual({ status: "draft", is_visible: false, stock_quantity: 20, cost: 33_350 });

    // Taken back whole: the shelf, the cost, and the product it made.
    await press(page, "الغيها");
    await expect(page.getByText("انلغت فاتورة شركة الروائح").first()).toBeVisible();
    expect(await onShelf(good)).toBe(60);
    expect((await rows(db.from("products").select("cost").eq("id", good.id).single())).cost).toBe(12_000);
});

test("what he owes stands on the day his money runs short, and a week later saves him", async ({ people }) => {
    const { shop, good } = await openWholesaler();
    const noor = await addBuyer(shop, { name: "محل النور" });
    // 240,000 reach him in seven days.
    await haveList(shop, noor, [{ good, qty: 12, price: 20_000 }], { due: 7 });
    const page = await people.merchant(shop.owner);
    await page.goto("/wholesale/sides");
    await page.getByRole("button", { name: "اكتبه" }).click();
    await type(window(page).getByRole("textbox", { name: "كل الكاش اللي عندك" }), "100000");
    await press(page, "احفظ");
    await expect(page.locator("main")).toContainText("الشهر كله يكفّيك");

    await haveBill(shop, { from: "شركة الروائح", total: 300_000, due: 3 });
    await page.reload();
    const main = page.locator("main");
    await expect(main).toContainText(/راح تنقصك\s*200,000/);
    await main.getByRole("button", { name: "أجّل شركة الروائح أسبوع" }).click();
    await expect(main).toContainText("الشهر كله يكفّيك");
    await main.getByRole("button", { name: /ثبّت موعده/ }).click();
    await expect(page.getByText(/الموعد صار يوم/).first()).toBeVisible();
    await page.reload();
    await expect(main).toContainText("الشهر كله يكفّيك");

    await main.getByRole("button", { name: "سدّد لـ شركة الروائح، الباقي 300,000" }).click();
    await type(window(page).getByRole("textbox").first(), "40000");
    await press(page, "احفظ الدفعة");
    await expect(main).toContainText("260,000");
    // It left his hand too: 100,000 less 40,000.
    await expect(main).toContainText(/عندك هسه\s*60,000/);
});

test("he needs money by a day: the shops that can bring it are asked, and what they pay climbs", async ({ people }) => {
    const { shop, good } = await openWholesaler();
    await rows(db.from("products").update({ stock_quantity: 600 }).eq("id", good.id).select("id"));
    const [noor, dijla] = [await addBuyer(shop, { name: "محل النور", phone: "07700000000" }), await addBuyer(shop, { name: "مركز دجلة" })];
    await haveList(shop, noor, [{ good, qty: 48, price: 20_000 }], { daysAgo: 40 });
    await haveList(shop, dijla, [{ good, qty: 12, price: 20_000 }], { daysAgo: 40 });
    await havePayment(shop, noor, 400_000, { daysAgo: 20 });
    await haveCash(shop, 0);

    const page = await people.merchant(shop.owner);
    await page.goto("/wholesale/sides");
    await page.getByRole("button", { name: "أحتاج فلوس" }).click();
    await window(page).getByRole("slider").fill("300000");
    await expect(window(page)).toContainText("يجيبها محل واحد");
    await press(page, "جهّز رسالة وحدة");
    const told = await toldBy(page, () => press(page, "دزها"));
    expect(told).toContain("560,000");
    // It is asked for what it usually pays at once, which covers what he needs.
    expect(told).toContain("أحتاج منك 400,000");
    await expect(window(page)).toContainText("اندزت لكلهم");
    await press(page, "إغلاق");

    const main = page.locator("main");
    await expect(main).toContainText(/وصلك لهسه\s*0/);
    await havePayment(shop, noor, 300_000);
    await page.reload();
    await expect(main).toContainText("وصلت، المبلغ كامل");
    await expect(main).toContainText("دفع 300,000");
    await main.getByRole("button", { name: "خلصت منها" }).click();
    await expect(main).not.toContainText("وصلت، المبلغ كامل");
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
    for (const table of ["wholesale_shops", "wholesale_moves", "wholesale_lines", "wholesale_suppliers", "wholesale_bills", "wholesale_bill_pays", "wholesale_goals"]) {
        const seen = await person.api.from(table).select("*", { count: "exact", head: true }).eq("tenant_id", shop.id);
        expect(seen.count ?? 0, table).toBe(0);
    }
    expect((await person.api.rpc("wholesale_home", { p_tenant_id: shop.id })).error).not.toBeNull();
    expect((await plain.owner.api.rpc("wholesale_home", { p_tenant_id: shop.id })).error).not.toBeNull();
    expect((await plain.owner.api.rpc("wholesale_sides", { p_tenant_id: shop.id })).error).not.toBeNull();
});
