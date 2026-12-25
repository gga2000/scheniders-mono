import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { ADMIN_URL, PLATFORM_URL, db, rows } from "../src/backend";
import { haveClip } from "../src/clips";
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

/** Settings > Backup: downloads the shop as an Excel file. */
async function excelBackup(page: Page): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
    await page.goto("/settings?section=vault");
    await page.getByRole("button", { name: /Excel/ }).first().click();
    // The key's fields fold away and the button slides up into their place: pressed on its way, it does not hear the press.
    await expect(page.locator("#vault-key-confirm")).toHaveCount(0);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "تصدير EXCEL" }).click()]);
    return { name: download.suggestedFilename(), mimeType: "application/octet-stream", buffer: await readFile(await download.path()) };
}

test("an Excel backup downloads, and reads back in the shop", async ({ people }) => {
    const shop = await openShop();
    await haveOrder(shop, await addProduct(shop, { name: "عطر العنبر" }), { customer: "حيدر جواد" });
    const page = await people.merchant(shop.owner);
    const file = await excelBackup(page);
    expect(file.name).toMatch(/\.xlsx$/);

    await page.locator('input[type="file"][accept*=".xlsx"]').setInputFiles(file);
    await page.getByRole("button", { name: "تحليل بيانات Excel" }).click();
    // Nothing changed since the backup, so the order and the product in it are the shop's own.
    await expect(page.getByText("0 جديد · 1 راح يتبدّل")).toHaveCount(2);
});

test("a product deleted after the backup comes back whole, its clip included", async ({ people }) => {
    const shop = await openShop();
    const product = await addProduct(shop, { name: "صندوق الهدايا" });
    await haveClip(shop, product);
    const [box]: { id: string }[] = await rows(db.from("categories").insert({ tenant_id: shop.id, name: "قطع الصندوق", slug: "box" }).select("id"));
    await rows(
        db
            .from("products")
            .update({
                box_slots: 6, box_category_id: box.id, made_to_order: true, lead_days_min: 2, lead_days_max: 4, occasions: ["birthday", "eid"], gift_addon: true,
                age_min_years: 3, age_max_years: 8, label_warnings: ["glass", "up"], label_rule: "noopen", storefront_stock: 5, storefront_sold_out: true,
                part_values: { [box.id]: ["شمعة", "وردة"] }, scent_notes: ["oud", "amber"],
            })
            .eq("id", product.id)
            .select("id"),
    );
    const read = () => rows(db.from("products").select("*").eq("id", product.id).single());
    const before = await read();
    const page = await people.merchant(shop.owner);
    const file = await excelBackup(page);
    await rows(db.from("products").delete().eq("id", product.id).select("id"));

    await page.locator('input[type="file"][accept*=".xlsx"]').setInputFiles(file);
    await page.getByRole("button", { name: "تحليل بيانات Excel" }).click();
    await page.getByRole("checkbox", { name: /أفهم إن هذا راح يبدّل/ }).check();
    await page.getByRole("button", { name: "تأكيد وتنفيذ الاستعادة" }).click();
    await expect(page.getByText("البيانات رجعت من الخزينة.", { exact: true })).toBeVisible();
    expect(await read()).toEqual({ ...before, updated_at: expect.any(String) });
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
