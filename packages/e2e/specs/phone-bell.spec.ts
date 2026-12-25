import { haveOrder } from "../src/orders";
import { addProduct, openPaidShop } from "../src/shop";
import { expect, test } from "../src/test";

test("the bell opens a list a phone can read", async ({ people }) => {
    const shop = await openPaidShop();
    await haveOrder(shop, await addProduct(shop), { status: "new", customer: "زهراء محمد" });
    const page = await people.merchantOnPhone(shop.owner);
    await page.goto("/orders");
    // A phone's first visit says the shop is ready before it opens the app.
    await page.getByRole("button", { name: "افتح التطبيق" }).tap();

    // The computer's bell is in the page too, hidden.
    await page.getByTitle("نشاطات النظام").filter({ visible: true }).tap();

    const panel = page.getByRole("dialog");
    await expect(panel.getByText("زهراء محمد").first()).toBeInViewport();
    const box = await panel.boundingBox();
    expect(box).toMatchObject({ x: 0, width: 390 });
    expect(box?.height).toBeGreaterThan(600);
});
