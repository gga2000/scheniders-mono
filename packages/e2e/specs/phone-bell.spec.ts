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
    // It grows into place as it opens: its size counts once it stands still.
    await expect.poll(() => panel.boundingBox()).toMatchObject({ x: 0, width: 390 });
    expect((await panel.boundingBox())?.height).toBeGreaterThan(600);
});
