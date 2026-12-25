import { db, rows } from "../src/backend";
import { haveOrder } from "../src/orders";
import { PASSWORD, addProduct, openShop, personFor, uniquePhone, uniqueSlug } from "../src/shop";
import { expect, test, type, type People } from "../src/test";
import { signIn } from "../src/session";

/** No mail leaves this machine: the address inside the mail Supabase would have sent. */
async function mailedLink(email: string, next: string): Promise<string> {
    const { data, error } = await db.auth.admin.generateLink({ type: "recovery", email });
    if (error) throw error;
    return `/api/auth/confirm?token_hash=${data.properties.hashed_token}&type=recovery&next=${next}`;
}

test("a forgotten password is changed from the mailed link, and the old one stops working", async ({ people }) => {
    const shop = await openShop();
    const page = await people.visitor();
    const link = await mailedLink(shop.owner.email, "/reset-password");
    await page.goto(link);
    await expect(page).toHaveURL(/\/reset-password/);
    const chosen = "Dijla-river-2027!";
    await type(page.getByLabel("كلمة المرور الجديدة", { exact: true }), chosen);
    await type(page.getByLabel("اكتب كلمة المرور مرة ثانية", { exact: true }), chosen);
    await page.getByRole("button", { name: "احفظ كلمة المرور" }).click();
    await expect(page.getByRole("heading", { name: "كلمة المرور انحفظت" })).toBeVisible();

    await expect(signIn(shop.owner.email, PASSWORD)).rejects.toThrow(/Invalid login/);
    expect((await signIn(shop.owner.email, chosen)).userId).toBe(shop.owner.userId);

    // The same link again, from another browser, opens nothing.
    const thief = await people.visitor();
    await thief.goto(link);
    await expect(thief).toHaveURL(/\/forgot-password\?link=expired/);
});

/** The owner makes a join link on the team page. */
async function invite(people: People, shop: Awaited<ReturnType<typeof openShop>>): Promise<string> {
    const page = await people.merchant(shop.owner);
    await page.goto("/team");
    await page.getByRole("button", { name: "دعوة عضو" }).click();
    const box = page.getByTestId("team-invite-dialog");
    await box.getByRole("tab", { name: "رقم واتساب" }).click();
    await type(box.getByPlaceholder("0770 123 4567"), uniquePhone());
    await box.getByLabel("الدور").selectOption({ label: "موظف" });
    await box.getByRole("button", { name: "إنشاء رابط الانضمام" }).click();
    const link = await box.locator("code").innerText();
    return new URL(link).pathname;
}

test("an invited employee joins by the link, works, and is out the moment the shop removes them", async ({ people }) => {
    const shop = await openShop();
    await haveOrder(shop, await addProduct(shop), { customer: "سارة محمود" });
    const link = await invite(people, shop);

    const email = `${uniqueSlug()}@fermi.test`;
    const page = await people.visitor();
    await page.goto(link);
    await type(page.getByLabel("اسمك"), "كرار علي");
    await type(page.getByLabel("البريد الإلكتروني"), email);
    await type(page.getByLabel("كلمة المرور (8 أحرف أو أكثر)"), PASSWORD);
    await page.getByRole("button", { name: "إنشاء الحساب" }).click();
    await page.getByRole("button", { name: "انضم للفريق" }).click();
    await expect(page).toHaveURL(/\/orders/);
    await expect(page.getByText("سارة محمود").first()).toBeVisible();

    const person = await personFor(email);
    expect(await rows(db.from("tenant_members").select("role, status").eq("tenant_id", shop.id).eq("user_id", person.userId).single())).toEqual({ role: "employee", status: "active" });
    // One link, one person.
    const second = await people.visitor();
    await second.goto(link);
    await expect(second.getByLabel("اسمك")).toHaveCount(0);

    // Switched off by the owner: the same sign-in, still open, reads nothing more.
    expect(await rows(person.api.from("orders").select("id"))).toHaveLength(1);
    const off = await shop.owner.api.rpc("set_team_member_active", { p_user_id: person.userId, p_is_active: false });
    expect(off.error).toBeNull();
    expect(await rows(db.from("tenant_members").select("status").eq("tenant_id", shop.id).eq("user_id", person.userId).single())).toEqual({ status: "suspended" });
    expect(await rows(person.api.from("orders").select("id"))).toHaveLength(0);
    expect((await person.api.from("orders").insert({ tenant_id: shop.id, customer_name: "x", phone: "07700000000", price: 1, items: [] })).error).not.toBeNull();
});
