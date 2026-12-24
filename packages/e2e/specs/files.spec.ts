import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ADMIN_URL, PLATFORM_URL } from "../src/backend";
import { haveOrder } from "../src/orders";
import { CONSOLE_OWNER, addProduct, openShop, personFor } from "../src/shop";
import { expect, test } from "../src/test";

// The files the apps make and read go through packages that get security
// updates of their own. These walk each one in the built apps, where a bundler
// can break what a unit test still passes.

test("the server prints a label file, one page per label", async ({ people }) => {
    const shop = await openShop();
    const page = await people.merchant(shop.owner);
    const label = (name: string) => `<div style="page-break-after:always">${name}</div>`;
    const answer = await page.request.post(`${PLATFORM_URL}/api/generate-batch-pdf`, {
        headers: { Authorization: `Bearer ${shop.owner.accessToken}` },
        data: { html: `<!DOCTYPE html><html><head><style>@page{size:80mm 120mm;margin:0}</style></head><body>${label("حيدر")}${label("زينب")}<div>سارة</div></body></html>` },
    });
    expect(answer.status()).toBe(200);
    const pdf = (await answer.body()).toString("latin1");
    expect(pdf.slice(0, 5)).toBe("%PDF-");
    expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(3);
});

test("an Excel backup downloads, and reads back in the shop", async ({ people }) => {
    const shop = await openShop();
    await haveOrder(shop, await addProduct(shop, { name: "عطر العنبر" }), { customer: "حيدر جواد" });
    const page = await people.merchant(shop.owner);
    await page.goto("/settings?section=vault");
    await page.getByRole("button", { name: /Excel/ }).first().click();
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "تصدير EXCEL" }).click()]);
    const file = await readFile(await download.path());
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);

    await page.locator('input[type="file"][accept*=".xlsx"]').setInputFiles({ name: download.suggestedFilename(), mimeType: "application/octet-stream", buffer: file });
    await page.getByRole("button", { name: "تحليل بيانات Excel" }).click();
    // Nothing changed since the backup, so the order and the product in it are the shop's own.
    await expect(page.getByText("0 جديد · 1 راح يتبدّل")).toHaveCount(2);
});

test("the staff console reads a merchant's Excel product list", async ({ people }) => {
    const shop = await openShop();
    const page = await people.staff(await personFor(CONSOLE_OWNER));
    const answer = await page.request.post(`${ADMIN_URL}/api/merchants/${shop.id}/product-import/read`, {
        headers: { Origin: ADMIN_URL },
        multipart: { file: { name: "products.xlsx", mimeType: "application/octet-stream", buffer: await readFile(join(__dirname, "../files/products.xlsx")) } },
    });
    const text = await answer.text();
    expect(answer.status(), text).toBe(200);
    expect(text).toContain("بخور ملكي");
    expect(text).toContain("18500");
});
