import { db, rows, storeUrl } from "../lib/backend";
import { addProduct, balanceOf, openShop, topUp } from "../lib/shop";
import { expect, test } from "../lib/test";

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
