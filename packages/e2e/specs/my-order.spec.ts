import type { Page } from "@playwright/test";
import { db, rows, storeUrl } from "../src/backend";
import { cardOf, expectStatus, fillOrder, orderById, ordersOf, type OrderRow } from "../src/orders";
import { addProduct, openShop, uniquePhone, type Shop } from "../src/shop";
import { expect, test, type } from "../src/test";

const HOME = "المنصور، شارع 14 رمضان";

/** Orders one piece on this phone and stays on the thank-you page. */
async function placeOrder(page: Page, shop: Shop, phone = uniquePhone()): Promise<OrderRow> {
    const product = await addProduct(shop);
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await fillOrder(page, phone);
    await page.getByRole("button", { name: "ثبّت طلبي" }).click();
    await expect(page).toHaveURL(/\/checkout\/success/);
    const [order] = await ordersOf(shop);
    return order;
}

const setTo = (order: OrderRow, status: string) => rows(db.from("orders").update({ status }).eq("id", order.id).select("id"));

const addressOf = async (order: OrderRow): Promise<string> => {
    const saved: { address_details: string } = await rows(db.from("orders").select("address_details").eq("id", order.id).single());
    return saved.address_details;
};

/** Sends a change straight to the store's own door, past every button the page hides. */
const push = (page: Page, shop: Shop, order: OrderRow, change: object): Promise<number> =>
    page.evaluate(async (body) => {
        const answer = await fetch("/api/my-order", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        return answer.status;
    }, { tenant_id: shop.id, order_id: order.id, ...change });

const NEW_ADDRESS = { action: "address", governorate: "BG", city: "الكرادة", details: "عنوان غريب" };

test("a shopper confirms, corrects the address and cancels from their own page", async ({ people }) => {
    const shop = await openShop();
    const page = await people.shopper();
    const order = await placeOrder(page, shop);
    await page.getByRole("button", { name: "معلوماتي صحيحة، أكّد" }).click();
    await expect(page.getByText("أكّدت معلوماتك")).toBeVisible();

    // The shop reads it as a new number to call. It is not the shop's own «confirmed».
    expect((await orderById(order.id)).status).toBe("new");
    const merchant = await people.merchant(shop.owner);
    await merchant.goto("/orders");
    await expect(cardOf(merchant, order).getByText("أكّد بنفسه، اتصل بيه").first()).toBeVisible();

    await page.goto(storeUrl(shop.slug, "/my-order"));
    await page.getByRole("button", { name: "غيّر العنوان" }).click();
    const sheet = page.getByRole("dialog");
    await type(sheet.getByLabel("المنطقة", { exact: true }), "الكرادة");
    await type(sheet.getByLabel("العنوان وأقرب نقطة دالة"), "شارع 62، يم الصيدلية");
    await sheet.getByRole("button", { name: "احفظ" }).click();
    await expect(page.getByText("انحفظ التعديل")).toBeVisible();
    expect(await addressOf(order)).toBe("شارع 62، يم الصيدلية");

    await page.getByRole("button", { name: "ألغي الطلب" }).click();
    await sheet.getByRole("button", { name: "غيّرت رأيي" }).click();
    await sheet.getByRole("button", { name: "إي، ألغي الطلب" }).click();
    await expectStatus(order.id, "cancelled");
});

test("once the shop confirmed, a cancel is a question the shop answers", async ({ people }) => {
    const shop = await openShop();
    const page = await people.shopper();
    const order = await placeOrder(page, shop);
    await setTo(order, "confirmed");

    await page.goto(storeUrl(shop.slug, "/my-order"));
    await page.getByRole("button", { name: "ألغي الطلب" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("button", { name: "غيّرت رأيي" }).click();
    await sheet.getByRole("button", { name: "دز طلب الإلغاء" }).click();
    await expect(page.getByText("وصلت للمتجر، ننتظر الرد")).toBeVisible();
    expect((await orderById(order.id)).status).toBe("confirmed");

    const merchant = await people.merchant(shop.owner);
    await merchant.goto("/orders");
    await cardOf(merchant, order).getByText("علي حسن").first().click();
    const window = merchant.getByRole("dialog").first();
    await expect(window.getByText("يريد يلغي الطلب")).toBeVisible();
    await window.getByLabel("رد على الزبون (اختياري)").fill("الطلب طلع ويا المندوب");
    await window.getByRole("button", { name: "ما نكدر" }).click();
    await expect(window.getByText("ما وافقت")).toBeVisible();

    await page.reload();
    await expect(page.getByText("المتجر ما كدر")).toBeVisible();
    await expect(page.getByText("الطلب طلع ويا المندوب")).toBeVisible();
    expect((await orderById(order.id)).status).toBe("confirmed");
});

test("on the road nothing in the order can change any more, only a message to the shop", async ({ people }) => {
    const shop = await openShop();
    const page = await people.shopper();
    const order = await placeOrder(page, shop);
    await setTo(order, "confirmed");
    await setTo(order, "in_transit");

    await page.goto(storeUrl(shop.slug, "/my-order"));
    await expect(page.getByRole("button", { name: "وصّله يوم ثاني" })).toBeVisible();
    await expect(page.getByRole("button", { name: "غيّر العنوان" })).toHaveCount(0);
    for (const change of [NEW_ADDRESS, { action: "phone", phone: uniquePhone() }, { action: "cancel", reason: "price" }, { action: "confirm" }]) {
        expect(await push(page, shop, order, change), change.action).toBe(409);
    }
    expect(await addressOf(order)).toBe(HOME);
    expect(await orderById(order.id)).toMatchObject({ status: "in_transit", phone: order.phone });

    await page.getByRole("button", { name: "وصّله يوم ثاني" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /^باجر/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "دز للمتجر" }).click();
    await expect(page.getByText("وصلت للمتجر، ننتظر الرد")).toBeVisible();
    const asked = await rows(db.from("order_shopper_requests").select("kind, status").eq("order_id", order.id));
    expect(asked).toEqual([{ kind: "not_home", status: "open" }]);
});

test("nobody else opens or changes the order: not a stranger, not another shop, not the phone and number on the parcel", async ({ people }) => {
    const [shop, other] = await Promise.all([openShop(), openShop("متجر ثاني")]);
    const phone = uniquePhone();
    const owner = await people.shopper();
    const order = await placeOrder(owner, shop, phone);
    const mine = (await owner.context().cookies()).find((cookie) => cookie.name === "fm_orders");
    expect(mine).toMatchObject({ httpOnly: true, sameSite: "Lax" });

    const stranger = await people.shopper();
    const refused = async (status: number) => {
        expect(await push(stranger, shop, order, NEW_ADDRESS)).toBe(status);
        expect(await push(stranger, shop, order, { action: "cancel", reason: "price" })).toBe(status);
    };
    await stranger.goto(storeUrl(shop.slug, "/my-order"));
    await expect(stranger.getByText("ماكو طلب مفتوح على هذا الموبايل")).toBeVisible();
    await refused(404);

    // A true signature under claims somebody wrote themselves.
    const [version, , signature] = (mine?.value ?? "").split("~");
    const claims = Buffer.from(JSON.stringify({ t: shop.id, o: order.id, l: "f", exp: Date.now() + 86_400_000 })).toString("base64url");
    await stranger.goto(storeUrl(shop.slug, `/my-order/open/${version}~${claims}~${signature}`));
    await expect(stranger.getByText("ماكو طلب مفتوح على هذا الموبايل")).toBeVisible();
    await refused(404);

    // A real token of this shop opens nothing at another shop's address.
    await stranger.goto(storeUrl(other.slug, `/my-order/open/${mine?.value}`));
    await expect(stranger.getByText("ماكو طلب مفتوح على هذا الموبايل")).toBeVisible();

    // Phone and order number are printed on the parcel: they show the order, with the address and number hidden.
    await stranger.goto(storeUrl(shop.slug, "/track"));
    await type(stranger.getByPlaceholder("0770 000 0000"), phone);
    await stranger.getByRole("button", { name: "عندك رقم الطلب؟ ضيفه" }).click();
    await type(stranger.getByRole("textbox").nth(1), order.order_id);
    await stranger.keyboard.press("Enter");
    await stranger.getByRole("button", { name: "افتح صفحة طلبك" }).click();
    await expect(stranger.getByText(order.order_id).first()).toBeVisible();
    await expect(stranger).toHaveURL(/\/my-order/);
    await expect(stranger.locator("body")).not.toContainText(HOME);
    expect((await stranger.content()).replace(/[\s-]/g, "")).not.toContain(phone.slice(1));
    await expect(stranger.getByRole("button", { name: /غيّر|ألغي|أكّد/ })).toHaveCount(0);
    expect(await push(stranger, shop, order, NEW_ADDRESS)).toBeGreaterThanOrEqual(400);
    expect(await push(stranger, shop, order, { action: "cancel", reason: "price" })).toBeGreaterThanOrEqual(400);

    expect(await addressOf(order)).toBe(HOME);
    expect(await orderById(order.id)).toMatchObject({ status: "new", phone: order.phone });

    // The link itself, as the shop sends it, opens the whole order on any phone.
    const invited = await people.shopper();
    await invited.goto(storeUrl(shop.slug, `/my-order/open/${mine?.value}`));
    await expect(invited).toHaveURL(/\/my-order$/);
    await expect(invited.getByRole("button", { name: "غيّر العنوان" })).toBeVisible();
});
