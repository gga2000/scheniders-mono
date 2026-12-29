import { addProduct, openPaidShop } from "../src/shop";
import { expect, test } from "../src/test";

/**
 * «الصق رسالة» on New order. The AI reader is a paid call to Google, so its
 * answer is given here; the press, the copied text and the form are real.
 */
test("one press reads the copied message and fills the order", async ({ people }) => {
    const shop = await openPaidShop();
    await addProduct(shop);
    const page = await people.merchant(shop.owner);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    const sent: { message: string; catalogue: string[] }[] = [];
    await page.route("**/api/orders/analyze-message", (route) => {
        sent.push(route.request().postDataJSON());
        return route.fulfill({
            json: {
                success: true,
                data: { customer_name: "زينب كاظم", phone: "07701234567", secondary_phone: "", city: "بغداد", address: "الكرادة قرب الصيدلية", items: [{ ref: 1, quantity: 2 }], payment: "", delivery: "", source: "", internal_notes: "", notes: "" },
            },
        });
    });

    await page.goto("/orders");
    await page.getByRole("button", { name: "طلب جديد" }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByTestId("paste-order")).toBeVisible();
    const message = "هلو اريد عطر الاختبار عدد ٢، زينب كاظم 07701234567 بغداد الكرادة قرب الصيدلية";
    await page.evaluate((text) => navigator.clipboard.writeText(text), message);
    await dialog.getByTestId("paste-order").click();

    await expect(dialog.locator('input[value="زينب كاظم"]')).toBeVisible();
    await expect(dialog.locator('input[value="0770 123 4567"]')).toBeVisible();
    await expect(page.getByText("عبّيناه من الرسالة").first()).toBeVisible();
    expect(sent).toEqual([{ message, catalogue: ["عطر الاختبار"] }]);
});
