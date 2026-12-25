import { describe, it, expect } from "vitest";
import { PRODUCT_READ_COLUMNS, VARIANT_READ_COLUMNS } from "./repositories/product-columns";
import { PRODUCT_PART_RESTORE_COLUMNS, PRODUCT_RESTORE_COLUMNS, pickCustomerWrite, pickExtraWrite, pickProductWrite } from "./vault-restore";

const row = {
    id: "p1", name: "Oud", price: 1000, cost: 400, cost_breakdown_json: {}, stock_quantity: 5,
    open_box_quantity: 1, reserved_quantity: 3, tenant_id: "other-tenant", margin: 1, updated_at: "x",
};

describe("pickProductWrite", () => {
    it("forces the caller's tenant and drops cost, reserved and unknown columns", () => {
        const write = pickProductWrite(row, "mine");
        expect(write).toEqual({ id: "p1", name: "Oud", price: 1000, stock_quantity: 5, open_box_quantity: 1, tenant_id: "mine" });
    });

    it("restores stock counts from the file but never the reserved count or cost", () => {
        const write = pickProductWrite(row, "mine");
        expect(write).toMatchObject({ stock_quantity: 5, open_box_quantity: 1 });
        expect(write).not.toHaveProperty("reserved_quantity");
        expect(write).not.toHaveProperty("cost");
    });

    it("writes back every column a backup reads, except the ones the database keeps itself", () => {
        const read = PRODUCT_READ_COLUMNS.split(",").map((column) => column.trim());
        // A new product column fails here until a restore writes it too: left out, a deleted product comes back without it.
        expect(read.filter((column) => !PRODUCT_RESTORE_COLUMNS.includes(column))).toEqual(["updated_at", "reserved_quantity", "tenant_id"]);
    });

    it("keeps a clip of this shop, and leaves out one from another shop's folder", () => {
        const [mine, other, file] = ["22222222-2222-4222-8222-222222222222", "44444444-4444-4444-8444-444444444444", "33333333-3333-4333-8333-333333333333"];
        const clip = { path: `${mine}/${file}.mp4`, seconds: 6, sound: true };
        expect(pickProductWrite({ id: "p1", clip }, mine).clip).toEqual(clip);
        expect(pickProductWrite({ id: "p1", clip }, other).clip).toBeNull();
        expect(pickProductWrite({ id: "p1", clip: null }, mine).clip).toBeNull();
        expect(pickProductWrite({ id: "p1" }, mine)).not.toHaveProperty("clip");
    });
});

describe("pickCustomerWrite", () => {
    it("writes only customer columns into the caller's tenant", () => {
        expect(pickCustomerWrite({ customer_phone: "0770", tenant_id: "x", extra: 1, birthday: null }, "mine")).toEqual({
            customer_phone: "0770", birthday: null, tenant_id: "mine",
        });
    });
});

describe("pickExtraWrite", () => {
    it("forces the caller's tenant and drops columns that are not listed", () => {
        expect(pickExtraWrite("customer_tags", { id: "t1", name: "VIP", color: "red", tenant_id: "x", extra: 1 }, "mine")).toEqual({
            id: "t1", name: "VIP", color: "red", tenant_id: "mine",
        });
    });

    it("never writes a category's parent or brand in the first pass", () => {
        const write = pickExtraWrite("categories", { id: "c1", name: "Oud", parent_id: "c0", brand_id: "b1" }, "mine");
        expect(write).not.toHaveProperty("parent_id");
        expect(write).not.toHaveProperty("brand_id");
    });
});

describe("product parts", () => {
    it("writes back every column of a size that a backup reads, except the ones the database keeps itself", () => {
        const read = VARIANT_READ_COLUMNS.split(",").map((column) => column.trim());
        // A new size column fails here until a restore writes it too.
        expect(read.filter((column) => !PRODUCT_PART_RESTORE_COLUMNS.product_variants.includes(column))).toEqual(["updated_at", "tenant_id", "reserved_quantity"]);
    });
});
