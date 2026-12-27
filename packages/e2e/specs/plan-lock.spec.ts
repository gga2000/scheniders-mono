import { db, rows, storeUrl } from "../src/backend";
import { addProduct, balanceOf, openPaidShop, openShop, topUp } from "../src/shop";
import { expect, test, type } from "../src/test";

async function endTrial(tenantId: string): Promise<void> {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString();
    await rows(db.from("tenants").update({ trial_ends_at: yesterday }).eq("id", tenantId).select("id"));
    await rows(db.from("subscriptions").update({ current_period_end: yesterday }).eq("tenant_id", tenantId).select("id"));
}

test("a trial that ends locks the tools, keeps orders open, and money in the wallet brings it all back", async ({ people }) => {
    const shop = await openShop();
    await addProduct(shop);
    await endTrial(shop.id);

    const page = await people.merchant(shop.owner);
    await page.goto("/products");
    const lock = page.getByTestId("billing-lock-screen");
    await expect(lock).toBeVisible();
    await expect(lock).toContainText("تجربتك خلصت");
    await expect(page.getByTestId("billing-lock-price")).toContainText("25,000");

    await page.goto("/orders");
    await expect(page.getByRole("button", { name: "طلب جديد" })).toBeVisible();
    await expect(lock).toHaveCount(0);
    const store = await people.shopper();
    await store.goto(storeUrl(shop.slug));
    await expect(store.getByRole("banner")).toBeVisible();

    // The month is paid the moment the money lands, with nothing to press.
    await topUp(shop.id, 30_000);
    await page.goto("/products");
    await expect(lock).toHaveCount(0);
    await expect(page.getByText("عطر الاختبار").first()).toBeVisible();
    expect(await balanceOf(shop.id)).toBe(5_000);
    const paid = await rows(db.from("tenants").select("status").eq("id", shop.id).single());
    expect(paid.status).toBe("active");
});

test("a locked shop with money pays from its wallet with one press", async ({ people }) => {
    const shop = await openShop();
    await addProduct(shop);
    // Renewal switched off: money in the wallet alone never charges the month.
    await topUp(shop.id, 30_000);
    await endTrial(shop.id);
    await rows(db.from("subscriptions").update({ auto_renew: false }).eq("tenant_id", shop.id).select("id"));

    const page = await people.merchant(shop.owner);
    await page.goto("/products");
    const lock = page.getByTestId("billing-lock-screen");
    await lock.getByRole("button", { name: /ادفع/ }).click();
    await expect(lock).toHaveCount(0);
    expect(await balanceOf(shop.id)).toBe(5_000);
});

test("the small plan holds 50 products: the next one is refused with the way up", async ({ people }) => {
    const shop = await openPaidShop();
    await rows(db.from("tenants").update({ plan: "starter" }).eq("id", shop.id).select("id"));
    const fifty = Array.from({ length: 50 }, (_, i) => ({ tenant_id: shop.id, name: `عطر ${i + 1}`, price: 10_000, status: "active" }));
    await rows(shop.owner.api.from("products").insert(fifty).select("id"));

    const page = await people.merchant(shop.owner);
    await page.goto("/products/new");
    await type(page.getByRole("textbox", { name: "اسم المنتج" }), "الواحد والخمسين");
    await type(page.getByRole("textbox", { name: "سعر البيع" }), "10000");
    await page.getByRole("button", { name: "ضيف المنتج", exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText("50");
    const kept = await db.from("products").select("id", { count: "exact", head: true }).eq("tenant_id", shop.id);
    expect(kept.count).toBe(50);
});

test("a card the plan locks shows a sample of what is inside, marked as one", async ({ people }) => {
    const shop = await openPaidShop();
    await rows(db.from("tenants").update({ plan: "starter" }).eq("id", shop.id).select("id"));

    const page = await people.merchant(shop.owner);
    await page.goto("/store");
    const tile = page.getByTestId("plan-locked-tile-store.growth");
    await expect(tile.getByText("مثال", { exact: true })).toBeVisible();
    await expect(tile.getByTestId("plan-sample-funnel")).toBeVisible();
});
