import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Wallet top-ups must be one atomic statement with an idempotency check inside the
 * row lock. The old server action read the balance, wrote balance+amount, then logged
 * the transaction in three round trips: concurrent top-ups lost credit, and a failed
 * log insert left money added with no ledger row.
 * Migrations apply in version order, so the newest file defining the function is live.
 * That file can define other functions too (20261129212151 to 20261129213356 restate 48), so each
 * check reads this function's own definition, not the whole file.
 */
const dir = path.resolve(__dirname, "../../../packages/supabase/migrations");
const CREATE = /CREATE OR REPLACE FUNCTION public\.admin_topup_wallet\(/i;
const DROP_OLD = /DROP FUNCTION IF EXISTS public\.admin_topup_wallet\(uuid, numeric, text, uuid, text\)/i;

const migrations = fs
    .readdirSync(dir)
    .filter((f) => /^\d{14}_.+\.sql$/.test(f))
    .sort()
    .map((file) => ({ file, sql: fs.readFileSync(path.join(dir, file), "utf8").replace(/^\s*--.*$/gm, "") }));

/** The argument list of a definition: the text inside its first parentheses. */
function argumentList(definition: string): string {
    const open = definition.indexOf("(");
    let depth = 0;
    for (let at = open; at < definition.length; at += 1) {
        if (definition[at] === "(") depth += 1;
        if (definition[at] === ")") {
            depth -= 1;
            if (depth === 0) return definition.slice(open + 1, at);
        }
    }
    throw new Error("admin_topup_wallet definition with an unclosed argument list");
}

/** Each definition of the function in a file: from CREATE to the end of its dollar-quoted body. */
function definitions(sql: string): string[] {
    const found: string[] = [];
    for (const match of sql.matchAll(new RegExp(CREATE.source, "gi"))) {
        const rest = sql.slice(match.index);
        const opening = /\bAS\s+(\$\w*\$)/i.exec(rest);
        if (!opening) throw new Error("admin_topup_wallet definition with no dollar-quoted body");
        const close = rest.indexOf(opening[1], opening.index + opening[0].length);
        found.push(rest.slice(0, close + opening[1].length));
    }
    return found;
}

describe("admin_topup_wallet definition", () => {
    const definers = migrations.filter(({ sql }) => CREATE.test(sql));
    const newestFile = definers[definers.length - 1];
    const newest = definitions(newestFile.sql).at(-1) ?? "";

    it("accepts a reference id and locks the wallet row before the idempotency lookup", () => {
        expect(newest).toMatch(/_reference_id text DEFAULT NULL/i);
        const lock = newest.search(/FOR UPDATE/i);
        const lookup = newest.search(/reference_id\s*=\s*_reference_id/i);
        expect(lock).toBeGreaterThan(-1);
        expect(lookup).toBeGreaterThan(lock);
    });

    it("writes the reference id on the ledger row and stays service-role only", () => {
        expect(newest).toMatch(/INSERT INTO public\.wallet_transactions[\s\S]*reference_id/i);
        expect(newestFile.sql).toMatch(/REVOKE ALL ON FUNCTION public\.admin_topup_wallet\([^)]*\) FROM (PUBLIC, )?anon, authenticated/i);
        expect(newestFile.sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.admin_topup_wallet\([^)]*\) TO service_role/i);
    });

    it("drops the 5-arg overload so an omitted reference id is not ambiguous", () => {
        const drop = migrations.find(({ file }) => file.startsWith("20261102052000_"));
        expect(drop?.sql).toMatch(DROP_OLD);
        // No migration after that drop creates the overload without a reference id again.
        const fiveArg = migrations.filter(({ sql }) => definitions(sql).some((d) => !/_reference_id/i.test(argumentList(d))));
        expect(fiveArg.every(({ file }) => file < "20261102052000")).toBe(true);
    });
});
