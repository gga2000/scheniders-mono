import { storeUrl } from "../src/backend";
import { ordersOf } from "../src/orders";
import { addProduct, changeStore, openShop, uniquePhone } from "../src/shop";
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

test("the buttons of a product page stay where they are as the page comes alive", async ({ people }) => {
    const shop = await openShop();
    await changeStore(shop, (saved) => ({ ...saved, commerce: { ...saved.commerce, delivery_promise: { baghdad_hours: 24, provinces_hours: 48 } } }));
    const product = await addProduct(shop, { price: 25_000 });
    const page = await people.shopper();
    let wake = () => {};
    const asleep = new Promise<void>((done) => (wake = done));
    await page.route(/\/_next\/static\/.+\.js/, async (route) => {
        await asleep;
        await route.fallback();
    });
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`), { waitUntil: "commit" });
    await expect(page.getByText("الوصول المتوقع")).toBeVisible();
    // From the phone field to the buttons, with the day between them.
    const gap = () =>
        page.evaluate(() => {
            const button = [...document.querySelectorAll("form button")].find((one) => one.textContent?.includes("أضف للسلة"));
            const phone = document.querySelector("form input[name=phone]");
            if (!button || !phone) throw new Error("the product page has no order form");
            return Math.round(button.getBoundingClientRect().top - phone.getBoundingClientRect().top);
        });
    const before = await gap();
    wake();
    await expect(page.locator("[data-arrival-day]")).toBeVisible();
    expect(await gap()).toBe(before);
});

// On a slow line the box answers late. A press in the very moment its card is
// drawn, before the page has done anything else, finds the button where it is seen.
for (const says of ["the place", "the place and the day it arrives"]) {
    test(`an order pressed the moment the box says ${says} is sent`, async ({ people }) => {
        const shop = await openShop();
        if (says !== "the place") {
            await changeStore(shop, (saved) => ({ ...saved, commerce: { ...saved.commerce, delivery_promise: { baghdad_hours: 24, provinces_hours: 48 } } }));
        }
        const product = await addProduct(shop, { price: 25_000 });
        const page = await people.shopper();
        await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
        await page.getByRole("button", { name: "أضف للسلة" }).click();
        await expect(page.getByRole("link", { name: /\(1\)/ })).toBeVisible();
        await page.goto(storeUrl(shop.slug, "/checkout"));
        await type(page.getByLabel("الاسم الكامل"), "علي حسن");
        await type(page.getByLabel(/رقم الموبايل/), uniquePhone());

        // What reads the address comes with the first touch of the box, here after a second.
        await page.route(/\/_next\/static\/.+\.js/, async (route) => {
            await new Promise((done) => setTimeout(done, 1_000));
            await route.fallback();
        });
        const DRAWN = "the card is drawn ";
        const drawn = page.waitForEvent("console", (message) => message.text().startsWith(DRAWN));
        const order = page.locator("form").getByRole("button", { name: /ثبّت طلبي/ });
        await order.evaluate((button, said) => {
            new MutationObserver((_, watch) => {
                if (!document.querySelector("[data-address=found]")) return;
                watch.disconnect();
                const { left, top, width, height } = button.getBoundingClientRect();
                console.log(`${said}${left + width / 2} ${top + height / 2}`);
                // A slow phone, busy while the finger comes down.
                const until = performance.now() + 400;
                while (performance.now() < until);
            }).observe(document.body, { childList: true, subtree: true });
        }, DRAWN);
        await type(page.getByLabel("عنوانك"), "بغداد، المنصور، شارع 14 رمضان");
        const [x, y] = (await drawn).text().slice(DRAWN.length).split(" ").map(Number);
        await page.mouse.click(x, y);
        await expect(page).toHaveURL(/\/checkout\/success/);
        expect(await ordersOf(shop)).toHaveLength(1);
    });
}
