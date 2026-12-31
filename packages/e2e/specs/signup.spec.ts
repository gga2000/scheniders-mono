import type { Page } from "@playwright/test";
import { PLATFORM_URL, anonymous, db, rows, storeUrl } from "../src/backend";
import { googleAccount, googleSaysItIs } from "../src/google";
import { CONSOLE_OWNER, PASSWORD, addProduct, balanceOf, changeStore, openShop, personFor, signUp, uniqueAddress, uniquePhone, uniqueSlug } from "../src/shop";
import { expect, test, type } from "../src/test";

const DAY = 86_400_000;

/** The sign-up door allows ten tries an hour from one address. Only the app hears this one: the sign-in server takes no header it does not know. */
async function fromItsOwnAddress(page: Page): Promise<Page> {
    const address = uniqueAddress();
    await page.route(
        (url) => url.href.startsWith(`${PLATFORM_URL}/api/auth/signup`),
        (route) => route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": address } }),
    );
    return page;
}

const goOn = (page: Page) => page.locator("form button[type=submit]").click();

/** One question at a time: what they sell, then what the shop is called. */
async function nameTheShop(page: Page, name: string, slug: string): Promise<void> {
    await page.getByTestId("signup-sells-perfume").click();
    await goOn(page);
    await type(page.locator("#signup-business-name"), name);
    await page.getByTestId("signup-store-address-change").click();
    await type(page.locator("#signup-store-address"), slug);
    await goOn(page);
}

/** Then their WhatsApp number, or none. */
async function giveNumber(page: Page, phone: string | null): Promise<void> {
    if (phone === null) return page.getByTestId("signup-phone-skip").click();
    await type(page.locator("#signup-phone"), phone);
    await goOn(page);
}

/** The shop opens on film, then for real. */
async function throughTheFilm(page: Page): Promise<void> {
    await page.getByTestId("signup-shop-opens-skip").click();
    await expect(page).toHaveURL(/\/orders$/);
}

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
    const page = await fromItsOwnAddress(await people.visitor());
    await page.goto("/signup");
    await nameTheShop(page, "عطور دجلة", slug);
    await giveNumber(page, uniquePhone());
    await type(page.locator("#signup-email"), email);
    await type(page.locator("#signup-password"), PASSWORD);
    await goOn(page);

    // Signed in, on the guide, with one line about the e-mail.
    await throughTheFilm(page);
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

test("a merchant signs up with Google on a phone: there and back with every answer kept, no password, no mail to look for", async ({ people }) => {
    const slug = uniqueSlug();
    const phone = uniquePhone();
    const account = await googleAccount(`${slug}@fermi.test`);
    const page = await fromItsOwnAddress(await people.shopper());
    await googleSaysItIs(page, account);
    await page.goto(`${PLATFORM_URL}/signup`);
    await nameTheShop(page, "عطور الفرات", slug);
    await giveNumber(page, phone);
    await page.getByTestId("signup-google").click();

    // Back on the same question, which asks for no e-mail and no password now.
    await expect(page.getByTestId("signup-google-account")).toContainText(account.email);
    await expect(page.locator("#signup-email, #signup-password")).toHaveCount(0);
    // Checked by the page's own code: from here on a press makes the shop.
    await expect(page.getByTestId("signup-store-address-line")).toHaveAttribute("data-state", "available");
    await goOn(page);
    await throughTheFilm(page);
    await expect(page.getByText("أساسيات متجرك")).toBeVisible();
    await expect(page.getByTestId("confirm-email-strip")).toBeHidden();

    const shop = await rows(db.from("tenants").select("business_name, status, contact_email, contact_phone, tenant_members(user_id, role, status)").eq("slug", slug).single());
    expect(shop).toEqual({
        business_name: "عطور الفرات",
        status: "trial",
        contact_email: account.email,
        contact_phone: phone,
        tenant_members: [{ user_id: account.userId, role: "admin", status: "active" }],
    });
});

test("someone who came in with Google and has no shop opens one from there, and Google then leads into it", async ({ people }) => {
    const slug = uniqueSlug();
    const account = await googleAccount(`${slug}@fermi.test`);
    const page = await fromItsOwnAddress(await people.visitor());
    await googleSaysItIs(page, account);
    await page.goto("/login");
    await page.getByRole("button", { name: "كوكل" }).click();
    await page.getByTestId("open-shop-with-google").click();
    await nameTheShop(page, "عطور الرافدين", slug);
    await giveNumber(page, null);
    await expect(page.getByTestId("signup-google-account")).toContainText(account.email);
    await goOn(page);
    await throughTheFilm(page);
    // They had been put on the staff's list of people waiting for a shop.
    expect(await rows(db.from("access_requests").select("status").eq("user_id", account.userId))).toEqual([{ status: "approved" }]);

    // The sign-up page's own button makes them no second shop.
    const phone = await people.shopper();
    await googleSaysItIs(phone, account);
    await phone.goto(`${PLATFORM_URL}/signup?name=${encodeURIComponent("محل ثاني")}&sells=perfume&slug=${uniqueSlug()}`);
    await giveNumber(phone, null);
    await phone.getByTestId("signup-google").click();
    await expect(phone).toHaveURL(/\/orders$/);
    expect(await rows(db.from("tenant_members").select("tenants(slug)").eq("user_id", account.userId))).toEqual([{ tenants: { slug } }]);
});

test("someone who gave their number and left is on the staff's list, and the link staff send opens the sign-up where they stopped", async ({ people }) => {
    const slug = uniqueSlug();
    const phone = uniquePhone();
    const left = await fromItsOwnAddress(await people.visitor());
    await left.goto("/signup");
    await nameTheShop(left, `ليالي ${slug}`, slug);
    await giveNumber(left, phone);
    await expect(left.locator("#signup-email")).toBeVisible();
    const visit = async () => rows(db.from("signup_starts").select("id, shop_name, slug, sells, tenant_id").eq("phone", phone));
    await expect.poll(visit).toEqual([expect.objectContaining({ shop_name: `ليالي ${slug}`, slug, sells: ["perfume"], tenant_id: null })]);
    const [{ id }] = await visit();
    await left.close();

    // The list leaves out who is still typing: ten minutes later they are on it.
    await rows(db.from("signup_starts").update({ last_seen_at: new Date(Date.now() - 20 * 60_000).toISOString() }).eq("id", id).select("id"));
    const staff = await people.staff(await personFor(CONSOLE_OWNER));
    await staff.goto("/trials");
    await staff.getByRole("button", { name: /ما كمّلوا التسجيل/ }).click();
    const line = staff.getByRole("listitem").filter({ hasText: `ليالي ${slug}` });
    await expect(line).toContainText("بعد ما راسلناه");
    const send = line.getByRole("link", { name: "دزله واتساب" });
    const chat = new URL((await send.getAttribute("href")) ?? "");
    expect(chat.pathname).toBe(`/964${phone.slice(1)}`);
    const back = chat.searchParams.get("text")?.match(/https:\/\/app\.usefermi\.com(\/signup\?back=[\w-]+)/)?.[1] ?? "";
    expect(back).toBe(`/signup?back=${id}`);
    await send.click();
    await expect(line).toContainText("راسلناه");
    await expect(line.getByRole("link", { name: "دزله مرة ثانية" })).toBeVisible();

    // On their phone: straight to the last question, every answer kept.
    const page = await fromItsOwnAddress(await people.shopper());
    await page.goto(`${PLATFORM_URL}${back}`);
    await type(page.locator("#signup-email"), `${slug}@fermi.test`);
    await type(page.locator("#signup-password"), PASSWORD);
    await goOn(page);
    await throughTheFilm(page);
    const shop = await rows(db.from("tenants").select("id, business_name, contact_phone").eq("slug", slug).single());
    expect(shop).toMatchObject({ business_name: `ليالي ${slug}`, contact_phone: phone });

    await staff.reload();
    await expect(line).toContainText("رجع وفتح محله");
    await expect(line.getByRole("link", { name: "افتح صفحة المتجر" })).toHaveAttribute("href", `/merchants/${shop.id}`);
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

test("the phone waits while the shop is set up on a computer, then opens the app", async ({ people }) => {
    const shop = await openShop();
    // As right after sign-up: nothing of the guide is done yet.
    await rows(db.from("merchant_guide_progress").delete().eq("tenant_id", shop.id).select("tenant_id"));
    const page = await people.merchantOnPhone(shop.owner);
    await page.goto("/products/photos");
    await expect(page.getByTestId("phone-setup-screen")).toBeVisible();

    // The computer finishes the basics: a product with a photo, a name and a logo, the store published.
    const image = `${PLATFORM_URL}/icon.png`;
    const product = await addProduct(shop);
    await rows(db.from("products").update({ image_url: image }).eq("id", product.id).select("id"));
    await changeStore(shop, (saved) => ({
        ...saved,
        template: { ...(saved.template as object), source: "editor" },
        brand_kit: { ...(saved.brand_kit as object), identity: { name: shop.name, logo_url: image } },
    }));

    await page.getByRole("button", { name: "افتح التطبيق" }).click();
    await expect(page.getByRole("button", { name: "المتجر كله سوا" })).toBeVisible();
});
