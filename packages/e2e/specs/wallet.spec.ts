import { ADMIN_URL, db, rows } from "../lib/backend";
import { CONSOLE_OWNER, balanceOf, openShop, personFor } from "../lib/shop";
import { expect, test, type } from "../lib/test";

test("staff add money to a shop's wallet from the console, once", async ({ people }) => {
    const shop = await openShop();
    const page = await people.staff(await personFor(CONSOLE_OWNER));
    await page.goto(`/merchants/${shop.id}`);
    await page.getByRole("button", { name: "Add money" }).click();
    await page.getByRole("button", { name: "10,000", exact: true }).click();
    await type(page.getByPlaceholder(/How did it come/), "Cash at the office");
    await page.getByRole("button", { name: /^Add .*10,000/ }).dblclick();

    await expect(page.locator("body")).toContainText(/Wallet, now\s*10,000 IQD/);
    expect(await balanceOf(shop.id)).toBe(10_000);
    const lines = await rows(db.from("wallet_transactions").select("type, amount_iqd, description").eq("tenant_id", shop.id));
    expect(lines).toEqual([{ type: "topup", amount_iqd: 10_000, description: "Cash at the office" }]);
    const log = await rows(db.from("admin_activity_logs").select("action").eq("tenant_id", shop.id).eq("action", "top_up_wallet"));
    expect(log).toHaveLength(1);
});

test("a merchant cannot open the console or add money to a wallet", async ({ people, request }) => {
    const shop = await openShop();
    const page = await people.staff(shop.owner);
    await page.goto("/merchants");
    await expect(page.getByRole("button", { name: "Add money" })).toHaveCount(0);
    await expect(page).not.toHaveURL(/\/merchants/);

    const tried = await request.post(`${ADMIN_URL}/api/billing/topup`, {
        headers: { cookie: shop.owner.cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join("; ") },
        data: { tenant_id: shop.id, amount: 10_000, description: "free money", request_id: crypto.randomUUID() },
    });
    expect([401, 403]).toContain(tried.status());
    const direct = await shop.owner.api.rpc("admin_topup_wallet", { _tenant_id: shop.id, _amount: 10_000, _description: "x" });
    expect(direct.error).not.toBeNull();
    await shop.owner.api.from("wallet").update({ balance_iqd: 999_999 }).eq("tenant_id", shop.id);
    expect(await balanceOf(shop.id)).toBe(0);
});
