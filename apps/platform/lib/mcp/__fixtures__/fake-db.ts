import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;

/**
 * An in-memory PostgREST stand-in for the MCP tool tests. Filters (`eq`, `is`,
 * `in`) apply to reads and to `update`, so a test that forgets a tenant filter
 * touches rows of another store and fails. `update` bumps `version` the way the
 * `increment_orders_version` trigger does.
 */
export function fakeDb(tables: Record<string, Row[]>, rpc: Record<string, (args: Row) => Row[] | Row> = {}) {
    const rpcCalls: { name: string; args: Row; options?: { get?: boolean } }[] = [];
    const calls: { table: string; op: "select" | "update" | "insert"; filters: string[]; payload?: unknown }[] = [];

    function from(table: string) {
        const filters: { desc: string; test: (r: Row) => boolean }[] = [];
        let op: "select" | "update" | "insert" = "select";
        let payload: Row | Row[] | undefined;
        let cap = Infinity;
        let offset = 0;
        let single: "maybe" | "one" | null = null;

        const run = () => {
            calls.push({ table, op, filters: filters.map((f) => f.desc), payload });
            const rows = tables[table] ?? (tables[table] = []);
            if (op === "insert") {
                // New rows get an id the way the column default would.
                const list = (Array.isArray(payload) ? payload : [payload as Row]).map((r, i) => ({ id: `${table}-${rows.length + i + 1}`, ...r }));
                rows.push(...list);
                return single ? { data: list[0], error: null } : { data: list, error: null };
            }
            const matched = rows.filter((r) => filters.every((f) => f.test(r)));
            if (op === "update") {
                for (const r of matched) Object.assign(r, payload, { version: Number(r.version ?? 0) + 1 });
            }
            const out = matched.slice(offset, offset + cap);
            if (single === "maybe") return { data: out[0] ?? null, error: null };
            if (single === "one") return out[0] ? { data: out[0], error: null } : { data: null, error: { message: "no rows" } };
            return { data: out, error: null, count: matched.length };
        };

        const chain = {
            select: () => chain,
            neq: () => chain,
            order: () => chain,
            range(fromRow: number, toRow: number) {
                offset = fromRow;
                cap = toRow - fromRow + 1;
                return chain;
            },
            or: () => chain,
            not: () => chain,
            eq(col: string, val: unknown) {
                filters.push({ desc: `${col}=${String(val)}`, test: (r) => r[col] === val });
                return chain;
            },
            is(col: string, val: null) {
                filters.push({ desc: `${col} is null`, test: (r) => (r[col] ?? null) === val });
                return chain;
            },
            in(col: string, vals: unknown[]) {
                filters.push({ desc: `${col} in`, test: (r) => vals.includes(r[col]) });
                return chain;
            },
            // Recorded, not applied: a test seeds only rows inside the range.
            gte(col: string, val: unknown) {
                filters.push({ desc: `${col}>=${String(val)}`, test: () => true });
                return chain;
            },
            lte: () => chain,
            gt: () => chain,
            ilike: () => chain,
            lt: () => chain,
            like: () => chain,
            limit(n: number) {
                cap = n;
                return chain;
            },
            update(patch: Row) {
                op = "update";
                payload = patch;
                return chain;
            },
            insert(rows: Row | Row[]) {
                op = "insert";
                payload = rows;
                return chain;
            },
            maybeSingle() {
                single = "maybe";
                return Promise.resolve(run());
            },
            single() {
                single = "one";
                return Promise.resolve(run());
            },
            then<T>(resolve: (v: ReturnType<typeof run>) => T) {
                return Promise.resolve(run()).then(resolve);
            },
        };
        return chain;
    }

    const db = {
        from,
        // Awaitable as is, or after .order()/.range() like a set-returning RPC. A function may answer one object.
        rpc: (name: string, args: Row, options?: { get?: boolean }) => {
            rpcCalls.push({ name, args, options });
            const answer = rpc[name]?.(args) ?? [];
            const rows = Array.isArray(answer) ? answer : [];
            let slice = answer;
            const call = {
                order: () => call,
                range: (from: number, to: number) => {
                    slice = rows.slice(from, to + 1);
                    return call;
                },
                then: (resolve: (v: { data: Row[] | Row; error: null }) => unknown) => Promise.resolve({ data: slice, error: null }).then(resolve),
            };
            return call;
        },
    } as unknown as SupabaseClient;

    return { db, calls, rpcCalls, tables };
}
