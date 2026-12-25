import { PLATFORM_URL, db, rows, storeUrl } from "../src/backend";
import { PASSWORD, balanceOf, openShop, personFor, uniqueAddress, uniquePhone, uniqueSlug } from "../src/shop";
import { expect, test, type } from "../src/test";

const DAY = 86_400_000;

test("a merchant signs up, opens the e-mail link and lands in a shop on a 7-day trial", async ({ people }) => {
    const slug = uniqueSlug();
    const email = `${slug}@fermi.test`;
    const page = await people.visitor();
    await page.setExtraHTTPHeaders({ "x-forwarded-for": uniqueAddress() });
    const next = page.locator("form button[type=submit]");

    // One question at a time: what they sell, what the shop is called, how to reach them.
    await page.goto("/signup");
    await page.getByTestId("signup-sells-perfume").click();
    await next.click();
    await type(page.locator("#signup-business-name"), "عطور دجلة");
    await page.getByTestId("signup-store-address-change").click();
    await type(page.locator("#signup-store-address"), slug);
    await next.click();
    await type(page.locator("#signup-email"), email);
    await type(page.locator("#signup-password"), PASSWORD);
    await type(page.locator("#signup-phone"), uniquePhone());
    await next.click();
    await expect(page.getByTestId("signup-waiting")).toBeVisible();

    // No mail leaves this machine: take the token the mail would have carried.
    const link = await db.auth.admin.generateLink({ type: "magiclink", email });
    if (link.error) throw link.error;
    await page.goto(`/api/auth/confirm?token_hash=${link.data.properties.hashed_token}&type=${link.data.properties.verification_type}&next=/orders`);
    await expect(page).toHaveURL(/\/orders/);
    await expect(page.getByRole("dialog").getByRole("button", { name: "تخطي" })).toBeVisible();

    const shop = await rows(db.from("tenants").select("id, business_name, status, plan, trial_ends_at").eq("slug", slug).single());
    expect(shop).toMatchObject({ business_name: "عطور دجلة", status: "trial", plan: "growth" });
    const left = new Date(shop.trial_ends_at).getTime() - Date.now();
    expect(left).toBeGreaterThan(6.9 * DAY);
    expect(left).toBeLessThanOrEqual(7 * DAY);
    expect(await balanceOf(shop.id)).toBe(0);
    const member = await rows(db.from("tenant_members").select("role, status").eq("tenant_id", shop.id).single());
    expect(member).toEqual({ role: "admin", status: "active" });

    // The shop is open to shoppers from its first minute.
    const store = await people.shopper();
    await store.goto(storeUrl(slug));
    await expect(store.getByRole("banner")).toContainText("عطور دجلة");
});

test("the merchant signs in with e-mail and password, and a wrong password is refused", async ({ people }) => {
    const shop = await openShop();
    const page = await people.visitor();
    await page.goto("/login");
    await type(page.locator("#login-email"), shop.owner.email);
    await type(page.locator("#login-password"), "not-the-password-1");
    await page.locator("form button[type=submit]").click();
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toBeVisible();
    await expect(page).toHaveURL(/\/login/);

    await type(page.locator("#login-password"), PASSWORD);
    await page.locator("form button[type=submit]").click();
    await expect(page).toHaveURL(/\/orders/);
    await expect(page.getByRole("button", { name: "طلب جديد" })).toBeVisible();
});

test("an account cannot be used before its e-mail is confirmed", async ({ request }) => {
    const slug = uniqueSlug();
    const answer = await request.post(`${PLATFORM_URL}/api/auth/signup`, {
        headers: { "x-forwarded-for": uniqueAddress() },
        data: { email: `${slug}@fermi.test`, password: PASSWORD, business_name: "متجر", contact_phone: uniquePhone(), business_types: ["perfume"], slug },
    });
    expect(answer.ok()).toBe(true);
    await expect(personFor(`${slug}@fermi.test`)).rejects.toThrow(/not confirmed/);
});
