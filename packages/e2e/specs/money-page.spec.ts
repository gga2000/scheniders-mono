import { db, rows } from "../src/backend";
import { haveOrder } from "../src/orders";
import { addProduct, openPaidShop } from "../src/shop";
import { expect, test, type } from "../src/test";

test("the money page: what was delivered, less its cost and the shop's expenses", async ({ people }) => {
    const shop = await openPaidShop();
    const product = await addProduct(shop, { price: 40_000 });
    await rows(db.from("products").update({ cost: 15_000 }).eq("id", product.id).select("id"));
    // Only delivered orders are money: not a confirmed one, not a cancelled one.
    await haveOrder(shop, product, { status: "delivered", quantity: 2 });
    await haveOrder(shop, product, { status: "confirmed" });
    await haveOrder(shop, product, { status: "cancelled" });

    const page = await people.merchant(shop.owner);
    await page.goto("/finances?tab=expenses");
    await page.getByRole("button", { name: "سجّل أول مصروف" }).click();
    await type(page.getByRole("spinbutton"), "12000");
    await type(page.getByPlaceholder("مثال: إعلانات فيسبوك"), "أكياس تغليف");
    await page.getByRole("button", { name: "إضافة مصروف" }).click();
    await expect(page.getByText("أكياس تغليف")).toBeVisible();

    await page.getByRole("tab", { name: "الملخص" }).click();
    const profit = page.getByRole("heading", { name: "حساب الربح" }).locator("xpath=ancestor::section[1]");
    await expect(profit).toContainText(/المبيعات\s*طلب واحد\s*80,000/);
    await expect(profit).toContainText(/كلفة البضاعة.*30,000/);
    await expect(profit).toContainText(/صافي الربح\s*38,000/);
});
