import { storeUrl } from "../src/backend";
import { openShop } from "../src/shop";
import { expect, test, type } from "../src/test";

// The editor downloads each section's settings but not its drawing (apps/platform/build-loaders):
// the page is drawn by the store, inside the preview.
test("a title changed in the store editor shows in the preview, and in the store once published", async ({ people }) => {
    const shop = await openShop("عطور دجلة");
    const page = await people.merchant(shop.owner);
    await page.goto("/store/edit");
    const preview = page.frameLocator('iframe[title="Storefront preview"]');
    await expect(preview.getByRole("heading", { name: "يا هلا ومرحبا!" })).toBeVisible();

    await page.getByTestId("section-list-panel").getByText("غلاف ببطاقة عائمة").click();
    await type(page.getByTestId("auto-form-root.headline_i18n-input"), "عطور الشتا وصلت");
    const changed = { name: "عطور الشتا وصلت" };
    await expect(preview.getByRole("heading", changed)).toBeVisible();

    await page.getByRole("button", { name: "نشر", exact: true }).click();
    await page.getByRole("button", { name: "انشر متجري" }).click();
    await expect(page.getByText("تعديلات بعدك ما نشرتها")).toBeHidden();
    const shopper = await people.shopper();
    await shopper.goto(storeUrl(shop.slug));
    await expect(shopper.getByRole("heading", changed)).toBeVisible();
});
