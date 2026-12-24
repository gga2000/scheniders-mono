import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/*
 * Merchant app security audit, 24 Dec 2026. Migrations apply in version order, so the
 * newest file that defines a function is what runs: a later rewrite must keep these checks.
 */
const dir = path.resolve(__dirname, "../../../packages/supabase/migrations");
const files = fs
    .readdirSync(dir)
    .filter((f) => /^\d{14}_.+\.sql$/.test(f))
    .sort()
    .map((f) => fs.readFileSync(path.join(dir, f), "utf8").replace(/^\s*--.*$/gm, ""));

/** The newest body of a function. */
function live(name: string): string {
    const start = new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}\\(`, "i");
    const sql = files.filter((f) => start.test(f)).at(-1) ?? "";
    const from = sql.slice(sql.search(start));
    const tag = /AS (\$\w*\$)/i.exec(from)?.[1] ?? "$$";
    return from.split(tag)[1] ?? "";
}
/** The newest statement that starts with `start`. */
const newest = (start: RegExp) => files.flatMap((f) => f.split(";")).filter((s) => start.test(s)).at(-1) ?? "";

describe("money an order pays out", () => {
    it("a signed-in browser never creates a refund, turns an order into one, or goes below zero", () => {
        const guard = live("orders_after_sale_amount_guard");
        expect(guard).toMatch(/TG_OP = 'INSERT' THEN\s+IF coalesce\(NEW\.is_return, false\) OR coalesce\(NEW\.is_replacement, false\) THEN\s+RAISE/);
        expect(guard).toMatch(/NEW\.original_order_id IS DISTINCT FROM OLD\.original_order_id/);
        expect(guard).toMatch(/v_fee < 0/);
    });

    it("the guard runs for new orders and for every column that moves the amount", () => {
        expect(newest(/CREATE OR REPLACE TRIGGER trg_orders_after_sale_amount_guard/)).toMatch(
            /BEFORE INSERT OR UPDATE OF price, delivery_fee, is_return, is_replacement, original_order_id/,
        );
    });
});

describe("what staff see and move", () => {
    it("the reply of a new order hides every cost column from people without cost access", () => {
        for (const column of ["product_cost", "net_profit", "item_unit_costs"]) expect(live("mask_order_margin")).toContain(`'${column}'`);
    });

    it("the returns desk takes at most what the order holds and records what left the shelf", () => {
        const body = live("process_return");
        expect(body).toMatch(/> v_ordered THEN\s+RAISE/);
        // The shelf and the ledger move by the same exact figures, so an undo gives back what was taken.
        expect(body.match(/stock_quantity\s+= coalesce\(stock_quantity, 0\) \+ d_stock/g)).toHaveLength(2);
        expect(body).toMatch(/_order_id, 0, d_stock, d_open_box,\s+'return:'/);
    });

    it("pausing an admin spends a step-up grant", () => {
        expect(live("set_team_member_active")).toMatch(/IF v_grant IS NULL THEN\s+RAISE/);
    });

    it("product photos are written only with products.edit", () => {
        expect(live("storage_object_writable").match(/has_tenant_permission\([^)]*'products\.edit'\)/g)).toHaveLength(2);
    });

    it("nobody joins a chat as its owner", () => {
        expect(newest(/ALTER POLICY chat_members_self_insert/)).toContain("role = 'member'");
    });

    it("the product limit also sees a status change, after the archive state is synced", () => {
        expect(newest(/CREATE OR REPLACE TRIGGER trg_products_uu_plan_cap/)).toMatch(/UPDATE OF is_archived, is_supply, status/);
        expect("trg_products_uu_plan_cap" > "trg_products_sync_archive_state").toBe(true);
    });
});
