import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/*
 * process_return / undo_return read the order status with a plain SELECT, so two
 * concurrent calls (double click, two staff) both passed the checks: process_return
 * moved stock twice, undo_return restored it twice. Both must lock the order row
 * first, and process_return must refuse an order whose return is already live.
 * Migrations apply in version order, so the newest file defining a function is live.
 * That file can define other functions too (20261129212151 to 20261129213356 restate both of these
 * and 46 more), so each check reads the function's own definition, not the file.
 */
const dir = path.resolve(__dirname, "../../../packages/supabase/migrations");

/** The order row lock, with or without the shop check live has (SEC-4). */
const ORDER_LOCK = /FROM public\.orders WHERE id = _order_id(\s+AND tenant_id = _tenant_id)?\s+FOR UPDATE/i;

function newestBody(name: string): string {
    const create = new RegExp(String.raw`CREATE OR REPLACE FUNCTION public\.${name}\(`, "i");
    const files = fs
        .readdirSync(dir)
        .filter((f) => /^\d{14}_.+\.sql$/.test(f))
        .sort()
        .filter((f) => create.test(fs.readFileSync(path.join(dir, f), "utf8")));
    expect(files.length).toBeGreaterThan(0);
    const sql = fs.readFileSync(path.join(dir, files[files.length - 1]), "utf8").replace(/^\s*--.*$/gm, "");
    // The last definition in that file, from CREATE to the end of its dollar-quoted body.
    const starts = [...sql.matchAll(new RegExp(create.source, "gi"))];
    const rest = sql.slice(starts[starts.length - 1].index);
    const opening = /\bAS\s+(\$\w*\$)/i.exec(rest);
    if (!opening) throw new Error(`${name} definition with no dollar-quoted body`);
    return rest.slice(0, rest.indexOf(opening[1], opening.index + opening[0].length) + opening[1].length);
}

describe("process_return", () => {
    const body = newestBody("process_return");

    it("locks the order row before reading its status", () => {
        expect(body).toMatch(ORDER_LOCK);
    });

    it("refuses an order whose return is already live, judged by the ledger and undo rows, not status", () => {
        expect(body).toMatch(/reason LIKE 'return:%'/);
        expect(body).toMatch(/reason LIKE 'undo_return:%'/);
        expect(body).toMatch(/already processed/i);
    });
});

describe("undo_return", () => {
    const body = newestBody("undo_return");

    it("locks the order row before checking it is rejected", () => {
        expect(body).toMatch(ORDER_LOCK);
    });

    // Returns desk round 1: undo always set 'confirmed', so a parcel taken in
    // from «قيد التوصيل» or a delivered order came back in the wrong list.
    it("puts the order back where it was before the return, from its newest move into rejected", () => {
        expect(body).toMatch(/SELECT h\.from_status, h\.changed_at INTO v_back_to/);
        expect(body).toMatch(/h\.to_status = 'rejected'/);
        expect(body).toMatch(/SET status = v_back_to/);
        expect(body).not.toMatch(/SET status = 'confirmed'/);
    });

    it("never gives the same stock back twice, judged by the ledger", () => {
        expect(body).toMatch(/reason LIKE 'undo_return:%'/);
        expect(body).toMatch(/has no return to undo/);
    });
});
