import { db, rows, storeUrl } from "../src/backend";
import { addProduct, openShop, uniquePhone } from "../src/shop";
import { expect, test, type } from "../src/test";

const day = (from: number): string => new Date(Date.now() + 3 * 3_600_000 + from * 86_400_000).toISOString().slice(0, 10);

test("a late road is told to the governorate it touches, before and after the order", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop);
    const { store_config_v2: config }: { store_config_v2: { commerce?: object } } = await rows(
        db.from("tenants").select("store_config_v2").eq("id", shop.id).single(),
    );
    const commerce = {
        ...config.commerce,
        delivery_promise: { baghdad_hours: 24, provinces_hours: 24 },
        road_notices: [
            { id: "visit", governorates: ["KE"], text_i18n: { ar: "بسبب الزيارة، التوصيل يتأخر" }, delay_days: 2, until: day(3) },
            { id: "over", governorates: ["BG"], text_i18n: { ar: "تنبيه خلص" }, delay_days: 2, until: day(-1) },
        ],
    };
    await rows(db.from("tenants").update({ store_config_v2: { ...config, commerce } }).eq("id", shop.id).select("id"));

    const page = await people.shopper();
    const address = storeUrl(shop.slug, `/products/${product.id}`);
    const late = page.getByText("كربلاء: بسبب الزيارة، التوصيل يتأخر");
    await page.goto(address);
    const governorate = page.getByLabel("المحافظة");
    await governorate.selectOption("بغداد");
    await expect(late).toHaveCount(0);
    expect(await page.content()).not.toContain("تنبيه خلص");
    await governorate.selectOption("كربلاء");
    await expect(late).toBeVisible();
    await expect(page.getByText(/^يوصلك .+ بدل .+$/)).toBeVisible();

    await type(page.getByLabel("رقم الموبايل (يفضّل عليه واتساب)"), uniquePhone());
    await type(page.getByLabel("اسمك"), "علي حسن");
    await type(page.getByLabel("المنطقة والشارع"), "حي الحسين");
    await page.getByRole("button", { name: "ثبّت طلبي" }).click();
    await expect(page).toHaveURL(/\/checkout\/success/);
    // The store remembers the governorate: said once, on top of every page.
    await page.goto(address);
    await expect(late).toHaveCount(1);
    await expect(late).toBeInViewport();
    await page.goto(storeUrl(shop.slug, "/my-order"));
    await expect(late).toBeVisible();
});

test("a visit adds to the blocks it reached and the one it tapped", async ({ browser }) => {
    const shop = await openShop();
    await addProduct(shop);
    // The tests' own browser says it is a robot, and robots are not counted.
    const phone = await browser.newContext({
        viewport: { width: 390, height: 844 },
        userAgent: "Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Mobile Safari/537.36",
    });
    await phone.route((url) => !url.hostname.endsWith("localhost"), (route) => route.abort());
    const page = await phone.newPage();
    await page.goto(storeUrl(shop.slug));
    const grid = page.locator("[data-section-type='product_grid']");
    const id = await grid.getAttribute("data-section-id");
    const last = await page.locator("[data-section-id]").last().getAttribute("data-section-id");
    const counts = async (blocks: (string | null)[]) => {
        const { data } = await db.from("storefront_block_days").select("block_id, reached, tapped").eq("tenant_id", shop.id).eq("page", "home");
        return data?.filter((r) => blocks.includes(r.block_id)).sort((a, b) => a.block_id.length - b.block_id.length);
    };
    // Counted with the page still open: the browser inside Instagram can close
    // without telling it.
    await expect.poll(() => counts([""])).toEqual([{ block_id: "", reached: 1, tapped: 0 }]);
    await grid.getByRole("link").first().click();
    await expect.poll(() => counts(["", id, last])).toEqual([{ block_id: "", reached: 1, tapped: 0 }, { block_id: id, reached: 1, tapped: 1 }]);
    await phone.close();
});
