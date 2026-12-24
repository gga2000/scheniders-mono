import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { STUCK_TRANSIT_DAYS } from "@/lib/orders/stuck-in-transit";
import { isPrepaid } from "@/lib/order-money";

/*
 * get_cash_on_the_road() is the one rule for the money on the road (audit
 * E-01): Advanced Finances and the Finances strip both read it. It is
 * SECURITY DEFINER, so its gate must be get_finance_summary's, and the row
 * function behind it must not be callable directly. Its road must stay
 * finance_summary_core's road, parcel for parcel; the DB behaviour suite
 * (packages/supabase/tests/behaviour/cash-on-the-road) runs both on one
 * fixture, and this keeps the two texts from drifting apart in CI.
 */
const dir = path.resolve(__dirname, "../../../../packages/supabase/migrations");

const files = () => fs.readdirSync(dir).filter((f) => /^\d{14}_.+\.sql$/.test(f)).sort();
const read = (f: string) => fs.readFileSync(path.join(dir, f), "utf8").replace(/^\s*--.*$/gm, "");
/** The newest migration whose text contains `needle` (and matches `re`, when given). */
function newest(needle: string, re?: RegExp): string {
    const hits = files().filter((f) => {
        const sql = read(f);
        return sql.includes(needle) && (!re || re.test(sql));
    });
    expect(hits.length, needle).toBeGreaterThan(0);
    return read(hits[hits.length - 1]);
}
/**
 * The newest text of finance_summary_core that holds `re`: a migration that
 * replaces the function, or one that edits its live body in place (20261117000107).
 */
const summaryCoreWith = (re: RegExp) => {
    const hits = files().filter((f) => {
        const sql = read(f);
        return (sql.includes("CREATE OR REPLACE FUNCTION public.finance_summary_core(")
            || sql.includes("pg_get_functiondef('public.finance_summary_core(uuid,date,date)'")) && re.test(sql);
    });
    expect(hits.length, String(re)).toBeGreaterThan(0);
    return read(hits[hits.length - 1]);
};
const squash = (s: string) => s.replace(/\s+/g, " ").trim();
function part(sql: string, re: RegExp, label: string): string {
    const m = sql.match(re);
    expect(m, label).not.toBeNull();
    return squash(m?.[0] ?? "");
}

const ROAD_WHERE = /WHERE \(t\.prime_status IS NULL[\s\S]*?di\.status IN \('confirmed', 'completed'\)\)/;
const TRANSIT_FROM = /FROM public\.orders o\s+LEFT JOIN public\.prime_shipments ps[\s\S]*?AND o\.take_kind IS NULL/;
const GATE = /IF NOT \([\s\S]*?USING ERRCODE = '42501';/;
const PRIME_HELD = /prime_held AS \(\s*SELECT count\(\*\) AS parcels,[\s\S]*?'DELIVERED_CHANGE_PRICE'\)/;

describe("get_cash_on_the_road", () => {
    const road = newest("CREATE OR REPLACE FUNCTION public.get_cash_on_the_road(");
    const core = newest("CREATE OR REPLACE FUNCTION public.cash_on_the_road_core(");
    const summaryGate = newest("CREATE OR REPLACE FUNCTION public.get_finance_summary(");

    it("lets in exactly whom get_finance_summary lets in, and never while the bill is unpaid", () => {
        expect(part(road, GATE, "gate")).toBe(part(summaryGate, GATE, "summary gate"));
        expect(road).toMatch(/IF EXISTS \(SELECT 1 FROM public\.tenant_billing_lock\(_tenant_id\)\) THEN\s+RAISE EXCEPTION '[^']+' USING ERRCODE = 'PT402';/);
        expect(road).toMatch(/SECURITY DEFINER\s+SET search_path TO 'public', 'pg_temp'/);
    });

    it("is closed to signed-out callers, and its row function to every app role", () => {
        expect(road).toMatch(/REVOKE ALL ON FUNCTION public\.get_cash_on_the_road\(uuid\) FROM PUBLIC, anon;/);
        expect(road).toMatch(/GRANT EXECUTE ON FUNCTION public\.get_cash_on_the_road\(uuid\) TO authenticated;/);
        expect(core).toMatch(/REVOKE ALL ON FUNCTION public\.cash_on_the_road_core\(uuid\) FROM PUBLIC, anon, authenticated;/);
        expect(part(core, /CREATE OR REPLACE FUNCTION public\.cash_on_the_road_core\([\s\S]*?AS \$function\$/, "core header")).not.toMatch(/SECURITY DEFINER/);
    });

    it("reads the same in-transit orders as finance_summary_core's transit, scoped to the shop", () => {
        expect(part(core, TRANSIT_FROM, "transit")).toBe(part(summaryCoreWith(TRANSIT_FROM), TRANSIT_FROM, "summary transit"));
    });

    it("keeps the same parcels on the road as finance_summary_core's road", () => {
        expect(part(core, ROAD_WHERE, "road")).toBe(part(summaryCoreWith(ROAD_WHERE), ROAD_WHERE, "summary road"));
    });

    it("answers what Prime holds by finance_summary_core's own prime_held rule", () => {
        expect(part(road, PRIME_HELD, "prime held")).toBe(part(summaryCoreWith(PRIME_HELD), PRIME_HELD, "summary prime held"));
    });

    it("counts a prepaid parcel at 0, prepaid meaning what lib/order-money means", () => {
        // A gift its sender pays for collects nothing either (audit OR-13).
        expect(core).toMatch(/\(COALESCE\(o\.payment_status IN \('prepaid', 'paid'\), false\)\s+OR COALESCE\(o\.is_gift AND o\.payer = 'sender', false\)\) AS prepaid/);
        expect(core).toMatch(/CASE WHEN t\.prepaid THEN 0 ELSE t\.price END/);
        expect(["prepaid", "paid"].every((s) => isPrepaid(s))).toBe(true);
        expect(["cod", "pending", null, undefined].some((s) => isPrepaid(s))).toBe(false);
    });

    it("draws the stuck line where Finances and the orders page's stuck filter draw it", () => {
        const lines = road.match(/r\.since <= now\(\) - interval '(\d+) days'/g) ?? [];
        expect(lines).toHaveLength(2);
        for (const line of lines) expect(line).toContain(`'${STUCK_TRANSIT_DAYS} days'`);
    });
});
