import { PLATFORM_URL, anonymous, db, rows, storeUrl } from "../src/backend";
import { PASSWORD, balanceOf, openShop, personFor, signUp, uniqueAddress, uniquePhone, uniqueSlug } from "../src/shop";
import { expect, test, type } from "../src/test";

const DAY = 86_400_000;

/** No mail leaves this machine: the link one would have carried, made the way the app has it mailed again. */
async function mailedLink(userId: string, email: string): Promise<string> {
    expect(await rows(db.rpc("auth_close_unproven_account", { p_user_id: userId, p_new_address: false }))).toBe(true);
    const link = await db.auth.admin.generateLink({ type: "signup", email, password: PASSWORD });
    expect(await rows(db.rpc("auth_open_unproven_account", { p_user_id: userId }))).toBe(true);
    if (link.error) throw link.error;
    return `/api/auth/confirm?token_hash=${link.data.properties.hashed_token}&type=email&next=/orders`;
}

test("a merchant signs up and is in a shop on a 7-day trial at once; the link in the mail clears the line that asks for it", async ({ people }) => {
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

    // The shop opens on film, then for real: signed in, on the guide, with one line about the e-mail.
    await page.getByTestId("signup-shop-opens-skip").click();
    await expect(page).toHaveURL(/\/orders$/);
    await expect(page.getByRole("dialog").getByRole("button", { name: "تخطي" })).toBeVisible();
    await expect(page.getByTestId("confirm-email-strip")).toBeVisible();

    const shop = await rows(db.from("tenants").select("id, business_name, status, plan, trial_ends_at").eq("slug", slug).single());
    expect(shop).toMatchObject({ business_name: "عطور دجلة", status: "trial", plan: "growth" });
    const left = new Date(shop.trial_ends_at).getTime() - Date.now();
    expect(left).toBeGreaterThan(6.9 * DAY);
    expect(left).toBeLessThanOrEqual(7 * DAY);
    expect(await balanceOf(shop.id)).toBe(0);
    const { user_id: ownerId, ...member } = await rows(db.from("tenant_members").select("user_id, role, status").eq("tenant_id", shop.id).single());
    expect(member).toEqual({ role: "admin", status: "active" });

    // The shop is open to shoppers from its first minute.
    const store = await people.shopper();
    await store.goto(storeUrl(slug));
    await expect(store.getByRole("banner")).toContainText("عطور دجلة");

    // The mail is opened on another device: that one is told, not let in, and the shop's own page notices by itself.
    const phone = await people.visitor();
    await phone.goto(await mailedLink(ownerId, email));
    await expect(phone).toHaveURL(/\/login\?link=confirmed/);
    await expect(phone.getByText("تأكّد إيميلك")).toBeVisible();
    await expect(page.getByTestId("email-confirmed-line")).toBeVisible();
    await expect(page.getByTestId("confirm-email-strip")).toBeHidden();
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

test("until the e-mail is confirmed the shop is open, and staff and the password wait", async ({ request }) => {
    const shop = await signUp();
    const owner = await personFor(shop.email);
    const invite = async () => {
        const answer = await request.post(`${PLATFORM_URL}/api/team/invite`, {
            headers: { authorization: `Bearer ${owner.accessToken}` },
            data: { email: `${uniqueSlug()}@fermi.test`, role: "employee" },
        });
        return { status: answer.status(), code: (await answer.json()).code };
    };
    const setPassword = async () => {
        const answer = await request.post(`${PLATFORM_URL}/api/auth/password`, {
            headers: { origin: PLATFORM_URL, cookie: owner.cookies.map(({ name, value }) => `${name}=${value}`).join("; ") },
            data: { password: `${PASSWORD}-new` },
        });
        return { status: answer.status(), code: (await answer.json()).code };
    };
    const refused = { status: 403, code: "email_unproven" };
    expect(await invite()).toEqual(refused);
    expect(await setPassword()).toEqual(refused);

    // The sign-in server itself takes no new password either, asked past the app.
    const direct = anonymous();
    expect((await direct.auth.signInWithPassword({ email: shop.email, password: PASSWORD })).error).toBeNull();
    expect((await direct.auth.updateUser({ password: `${PASSWORD}-direct` })).error).not.toBeNull();

    const pressed = await request.get(`${PLATFORM_URL}${await mailedLink(shop.ownerId, shop.email)}`);
    expect(pressed.url()).toContain("/login?link=confirmed");
    expect((await invite()).status).toBe(200);
    expect((await setPassword()).status).toBe(200);
});
