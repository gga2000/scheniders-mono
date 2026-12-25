import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * No shop can see or change another shop's data: the rules every new table and
 * function must ship with, checked on the migrations since 1 Dec 2026 (all
 * older ones were read by hand or probed in the 24 Dec 2026 audit).
 *
 * New tables: row level security, plus either a policy or an explicit revoke
 * that makes the table server-only. A shop-writable table that links to
 * another shop-owned table also needs a same-shop guard on that link, because
 * a policy checks only the row's own tenant_id.
 *
 * New functions that run with the owner's rights (SECURITY DEFINER): a fixed
 * search_path, no visitor access, and a check of who is calling.
 *
 * Column grants are checked next door in column-grants.test.ts.
 */

const MIGRATIONS_DIR = path.resolve(__dirname, "../../../../packages/supabase/migrations");
const SINCE = "20261201000000";

/** Policies that let everyone read every row, on purpose. `table.policy` -> why. */
const OPEN_POLICIES: Record<string, string> = {
    "plan_features.anyone_read_plan_features": "plan list, the same for every shop",
};
/** Owner-rights functions a visitor may call. */
const VISITOR_FUNCTIONS: Record<string, string> = {};
/** Owner-rights functions a member may call that need no caller check. */
const NO_CALLER_CHECK: Record<string, string> = {
    shield_reasons_that_count: "sorts the reason words it is given; reads no shop's rows",
    require_plan_feature: "asks plan_opens(), which checks the shop is the caller's (plan-server-lock suite, check 7); returns no rows",
};
/** Writable links with no same-shop guard. `table.column` -> why it is safe. */
const UNGUARDED_LINKS: Record<string, string> = {
    "post_purchase_offers.offer_product_id": "its own trigger checks the products are this shop's",
    "offers.group_id": "tg_offer_scope_guard checks the group is this shop's",
    "order_packs.order_id": "its own trigger refuses another shop's order (order_pack_wrong_shop)",
    "order_serials.order_id": "its own trigger refuses another shop's order (order_serial_wrong_shop), and shops cannot update a row",
};
/** Files that lock their tables in a loop, which this parser cannot read. File -> the line that must stay. */
const LOCKED_IN_A_LOOP: Record<string, string> = {
    "20261216050000_admin_all_stores.sql": "ENABLE ROW LEVEL SECURITY', _t)",
};

const CALLER_CHECK =
    /auth\.uid\(\)|auth\.role\(\)|get_user_tenant_ids|has_tenant_permission|is_tenant_admin|require_current_tenant|till_live_session|chat_is_member|can_see_product_cost|can_view_dashboard_money/i;
/** Parents that are not one shop's rows. */
const SHARED_PARENTS = new Set(["tenants", "users", "user_profiles"]);

interface Source {
    file: string;
    sql: string;
}

function stripComments(sql: string): string {
    return sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
}

/** The text between the bracket at `open` and its partner. */
function bracketed(sql: string, open: number): string {
    let depth = 0;
    for (let i = open; i < sql.length; i++) {
        if (sql[i] === "(") depth++;
        else if (sql[i] === ")" && --depth === 0) return sql.slice(open + 1, i);
    }
    throw new Error("unclosed bracket");
}

const NAME = String.raw`(?:"?public"?\.)?"?([a-z_][a-z0-9_]*)"?`;

function namesIn(list: string): string[] {
    return list.split(",").map((n) => n.trim().replace(/"/g, "").replace(/^public\./i, "").replace(/\s*\([\s\S]*$/, ""));
}

interface Fn {
    file: string;
    head: string;
    body: string;
}

function findProblems(sources: Source[]): string[] {
    const problems: string[] = [];
    const clean = sources.map((s) => ({ file: s.file, sql: stripComments(s.sql) }));
    const all = clean.map((s) => s.sql).join("\n;\n");
    const has = (pattern: string) => new RegExp(pattern, "i").test(all);

    const dropped = new Set([...all.matchAll(new RegExp(String.raw`\bDROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?${NAME}`, "gi"))].map((m) => m[1]));
    const revokes = [...all.matchAll(/\bREVOKE\s+(?:ALL(?:\s+PRIVILEGES)?)\s+ON\s+(?:TABLE\s+)?([^;]*?)\s+FROM\s+([^;]*)/gi)];

    for (const { file, sql } of clean) {
        for (const m of sql.matchAll(new RegExp(String.raw`\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?((?:"?[a-z_]+"?\.)?"?[a-z_][a-z0-9_]*"?)\s*\(`, "gi"))) {
            const full = m[1].replace(/"/g, "");
            if (full.includes(".") && !full.startsWith("public.")) continue;
            const table = full.replace("public.", "");
            if (dropped.has(table) || (LOCKED_IN_A_LOOP[file] && sql.includes(LOCKED_IN_A_LOOP[file]))) continue;
            const on = String.raw`(?:ONLY\s+)?(?:"?public"?\.)?"?${table}"?`;

            if (!has(String.raw`\bALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?${on}\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY`)) {
                problems.push(`${file}: table ${table} has no ENABLE ROW LEVEL SECURITY`);
            }
            const policies = [...all.matchAll(new RegExp(String.raw`\bCREATE\s+POLICY\s+(?:"[^"]+"|\S+)\s+ON\s+${on}(?![a-z0-9_])[^;]*`, "gi"))].map((p) => p[0]);
            const serverOnly = ["anon", "authenticated"].every((role) =>
                revokes.some((r) => namesIn(r[1]).includes(table) && new RegExp(String.raw`\b${role}\b`, "i").test(r[2])));
            if (policies.length === 0 && !serverOnly) {
                problems.push(`${file}: table ${table} has no policy and is not revoked from anon and authenticated`);
            }

            const columns = bracketed(sql, m.index + m[0].length - 1);
            const writable = policies.some((p) => !/\bFOR\s+SELECT\b/i.test(p) && !/\bTO\s+service_role\b/i.test(p));
            if (!writable || !/\btenant_id\b/.test(columns)) continue;
            for (const link of columns.matchAll(/(?:^|,)\s*"?([a-z_][a-z0-9_]*)"?\s+uuid\b[^,]*?\bREFERENCES\s+((?:"?[a-z_]+"?\.)?"?[a-z_][a-z0-9_]*"?)/gi)) {
                const parent = link[2].replace(/"/g, "").replace(/^\w+\./, "");
                if (SHARED_PARENTS.has(parent) || UNGUARDED_LINKS[`${table}.${link[1]}`]) continue;
                if (!has(String.raw`enforce_parent_same_tenant\s*\(\s*'${link[1]}'\s*,\s*'${parent}'`)) {
                    problems.push(`${file}: ${table}.${link[1]} can point at another shop's ${parent} (add enforce_parent_same_tenant)`);
                }
            }
        }

        for (const m of sql.matchAll(new RegExp(String.raw`\bCREATE\s+POLICY\s+("[^"]+"|\S+)\s+ON\s+${NAME}([^;]*)`, "gi"))) {
            const [, rawName, table, rest] = m;
            const name = rawName.replace(/"/g, "");
            if (dropped.has(table) || /\bTO\s+service_role\s*(?:USING|WITH|$)/i.test(rest)) continue;
            if (/(?:USING|CHECK)\s*\(\s*\(*\s*true\s*\)/i.test(rest) && !OPEN_POLICIES[`${table}.${name}`]) {
                problems.push(`${file}: policy ${name} on ${table} is open to every shop`);
            }
        }
    }

    // The newest definition of a function is the one that runs.
    const functions = new Map<string, Fn>();
    for (const { file, sql } of clean) {
        for (const m of sql.matchAll(new RegExp(String.raw`\bCREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+${NAME}\s*\(`, "gi"))) {
            const open = /\$([a-z_]*)\$/gi;
            open.lastIndex = m.index;
            const tag = open.exec(sql);
            if (!tag) continue;
            const close = sql.indexOf(tag[0], tag.index + tag[0].length);
            const end = sql.indexOf(";", close);
            functions.set(m[1], {
                file,
                head: sql.slice(m.index, tag.index) + sql.slice(close + tag[0].length, end),
                body: sql.slice(tag.index, close),
            });
        }
    }
    const grants = [...all.matchAll(/\bGRANT\s+(?:EXECUTE|ALL(?:\s+PRIVILEGES)?)\s+ON\s+FUNCTION\s+([\s\S]*?)\s+TO\s+([^;]*)/gi)];
    for (const [name, fn] of functions) {
        if (!/\bSECURITY\s+DEFINER\b/i.test(fn.head)) continue;
        if (!/\bSET\s+search_path\b/i.test(fn.head)) problems.push(`${fn.file}: ${name}() runs with owner rights and no SET search_path`);
        const roles = grants
            .filter((g) => new RegExp(String.raw`(?:^|[\s,.])"?${name}"?\s*\(`, "i").test(g[1]))
            .map((g) => g[2]).join(" ");
        if (/\banon\b|\bpublic\b/i.test(roles) && !VISITOR_FUNCTIONS[name]) problems.push(`${fn.file}: ${name}() runs with owner rights and visitors can call it`);
        if (/\bauthenticated\b/i.test(roles) && !/\bRETURNS\s+trigger\b/i.test(fn.head) && !CALLER_CHECK.test(fn.body) && !NO_CALLER_CHECK[name]) {
            problems.push(`${fn.file}: ${name}() runs with owner rights and never checks who is calling`);
        }
    }
    return problems;
}

const migrations: Source[] = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d{14}_.*\.sql$/.test(f) && f >= SINCE)
    .sort()
    .map((file) => ({ file, sql: fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8") }));

describe("rules on new tables and functions", () => {
    it("every migration since December ships them", () => {
        expect(migrations.length).toBeGreaterThan(50);
        expect(findProblems(migrations)).toEqual([]);
    });

    const check = (sql: string) => findProblems([{ file: "x.sql", sql }]);
    const GOOD_TABLE = `CREATE TABLE public.t (id uuid, tenant_id uuid REFERENCES public.tenants(id), product_id uuid NOT NULL REFERENCES public.products(id));
        ALTER TABLE public.t ENABLE ROW LEVEL SECURITY;
        CREATE POLICY own ON public.t FOR ALL TO authenticated USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
        CREATE TRIGGER g BEFORE INSERT ON public.t FOR EACH ROW EXECUTE FUNCTION public.enforce_parent_same_tenant('product_id', 'products', 'id', 'uuid');`;
    const fn = (config: string, body: string, role: string) =>
        `CREATE FUNCTION public.f(p uuid) RETURNS int LANGUAGE sql SECURITY DEFINER ${config} AS $$ ${body} $$; GRANT EXECUTE ON FUNCTION public.f(uuid) TO ${role};`;

    it("accepts a table and a function with all their rules", () => {
        expect(check(GOOD_TABLE)).toEqual([]);
        expect(check(fn("SET search_path = ''", "SELECT 1 WHERE public.is_tenant_admin(p)", "authenticated"))).toEqual([]);
    });

    it.each([
        ["no row level security", GOOD_TABLE.replace(/ALTER TABLE[^;]*;/, ""), "no ENABLE ROW LEVEL SECURITY"],
        ["no policy and no revoke", GOOD_TABLE.replace(/CREATE POLICY[^;]*;/, ""), "no policy"],
        ["a policy open to everyone", GOOD_TABLE.replace(/USING[^;]*;/, "USING (true);"), "open to every shop"],
        ["an unguarded link", GOOD_TABLE.replace(/CREATE TRIGGER[^;]*;/, ""), "another shop's products"],
        ["no search_path", fn("", "SELECT 1 WHERE public.is_tenant_admin(p)", "authenticated"), "no SET search_path"],
        ["no caller check", fn("SET search_path = ''", "SELECT 1", "authenticated"), "never checks who is calling"],
        ["visitor access", fn("SET search_path = ''", "SELECT auth.uid()", "anon"), "visitors can call it"],
    ])("fails on %s", (_, sql, message) => {
        expect(check(sql).join("\n")).toContain(message);
    });
});

describe("the kinds of line an order's history may hold", () => {
    // Several threads add a kind by writing the whole list again: a list copied
    // before another one landed drops its kind, and that feature then fails live.
    it("each new list keeps every kind of the one before it", () => {
        const lists = fs.readdirSync(MIGRATIONS_DIR)
            .filter((f) => f.endsWith(".sql"))
            .sort()
            .flatMap((file) => {
                const sql = stripComments(fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"));
                const list = /ADD CONSTRAINT order_events_kind_check\s+CHECK\s*\(([\s\S]*?)\);/i.exec(sql);
                return list ? [{ file, kinds: [...list[1].matchAll(/'(\w+)'/g)].map((m) => m[1]) }] : [];
            });
        expect(lists.length).toBeGreaterThan(1);
        const dropped = lists.slice(1).flatMap((next, i) =>
            lists[i].kinds.filter((kind) => !next.kinds.includes(kind)).map((kind) => `${next.file} drops ${kind}`),
        );
        expect(dropped).toEqual([]);
    });
});
