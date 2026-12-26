import { storeUrl } from "../src/backend";
import { ordersOf } from "../src/orders";
import { addProduct, openShop, uniquePhone } from "../src/shop";
import { expect, test, type } from "../src/test";

// The press takes the shopper out of the address box, and what the box then
// says makes it taller: the button must not move away before the press ends.
for (const how of ["finger", "mouse"] as const) {
    test(`an order pressed right after writing the address is sent, by ${how}`, async ({ people }) => {
        const shop = await openShop();
        const product = await addProduct(shop, { price: 25_000 });
        const page = await people.shopper();
        await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
        await page.getByRole("button", { name: "أضف للسلة" }).click();
        await expect(page.getByRole("link", { name: /\(1\)/ })).toBeVisible();
        await page.goto(storeUrl(shop.slug, "/checkout"));
        await type(page.getByLabel("الاسم الكامل"), "علي حسن");
        await type(page.getByLabel(/رقم الموبايل/), uniquePhone());

        const address = page.getByLabel("عنوانك");
        await type(address, "بغداد");
        await expect(page.locator("[data-address=found]")).toBeVisible();
        const order = page.locator("form").getByRole("button", { name: /ثبّت طلبي/ });
        await order.evaluate((button) => button.scrollIntoView({ block: "center", behavior: "instant" }));
        const place = await order.boundingBox();
        if (!place) throw new Error("the order button is not on the page");
        // Near its upper edge, where a few pixels down are enough to miss it.
        const at = [place.x + place.width / 2, place.y + 6] as const;
        await address.fill("بغداد، المنصور، قرب جامع الرحمن");
        if (how === "finger") {
            await page.touchscreen.tap(...at);
        } else {
            await page.mouse.move(...at);
            await page.mouse.down();
            await page.waitForTimeout(90); // as long as a click takes a person
            await page.mouse.up();
        }
        await expect(page).toHaveURL(/\/checkout\/success/);
        expect(await ordersOf(shop)).toHaveLength(1);
    });
}
