/**
 * A small in-memory stand-in for the service-role Supabase client: filters are
 * really applied, updates really change rows, so a test can assert what a
 * guarded write did instead of which calls it made. Orders get their version
 * raised on every update, like the database's trigger.
 */

export type MemoryRow = Record<string, unknown>;

type Filter = (row: MemoryRow) => boolean;

/** `a->b->>c` reads JSON the way PostgREST does; anything else is a column. */
function read(row: MemoryRow, path: string): unknown {
    return path.split(/->>?/).reduce<unknown>((value, key) => (value === null || value === undefined ? undefined : (value as MemoryRow)[key]), row);
}

const same = (a: unknown, b: unknown) => (a ?? null) === (b ?? null);

export class MemorySupabase {
    tables: Record<string, MemoryRow[]> = {};
    /** Table → error every read or write of it answers with. */
    errors: Record<string, { message: string }> = {};
    /** Runs once before the next update of this table: what someone else does in between. */
    beforeUpdate: Record<string, () => void> = {};
    rpcs: Record<string, unknown> = {};
    private nextId = 1;

    rows(table: string): MemoryRow[] {
        return (this.tables[table] ??= []);
    }

    client() {
        return {
            from: (table: string) => this.query(table),
            rpc: async (name: string) => ({ data: this.rpcs[name] ?? null, error: null }),
        };
    }

    private query(table: string) {
        const filters: Filter[] = [];
        let write: { kind: "insert" | "update"; values: MemoryRow } | null = null;
        let columns: string | null = null;
        let newestFirst: string | null = null;
        let limit = Infinity;

        const project = (row: MemoryRow): MemoryRow => {
            const out: MemoryRow = { ...row };
            for (const part of (columns ?? "").split(",").map((c) => c.trim())) {
                const alias = /^(\w+):(.+->.+)$/.exec(part);
                if (alias) out[alias[1]] = read(row, alias[2]) ?? null;
            }
            return structuredClone(out);
        };

        const run = (): { data: MemoryRow[] | null; error: { message: string } | null } => {
            const error = this.errors[table];
            if (error) return { data: null, error };
            if (write?.kind === "insert") {
                const row = { id: `${table}-${this.nextId++}`, created_at: new Date().toISOString(), ...structuredClone(write.values) };
                this.rows(table).push(row);
                return { data: [project(row)], error: null };
            }
            if (write) {
                const interfere = this.beforeUpdate[table];
                if (interfere) {
                    delete this.beforeUpdate[table];
                    interfere();
                }
            }
            const hit = this.rows(table).filter((row) => filters.every((f) => f(row)));
            if (write) {
                for (const row of hit) Object.assign(row, structuredClone(write.values), table === "orders" ? { version: Number(row.version ?? 0) + 1 } : {});
                return { data: hit.map(project), error: null };
            }
            const by = newestFirst;
            const sorted = by ? [...hit].sort((a, b) => String(b[by]).localeCompare(String(a[by]))) : hit;
            return { data: sorted.slice(0, limit).map(project), error: null };
        };
        const one = async (required: boolean) => {
            const { data, error } = run();
            if (error) return { data: null, error };
            const row = data?.[0] ?? null;
            return { data: row, error: !row && required ? { message: "no rows", code: "PGRST116" } : null };
        };

        const chain = {
            select: (cols?: string) => { columns = cols ?? "*"; return chain; },
            insert: (values: MemoryRow) => { write = { kind: "insert", values }; return chain; },
            update: (values: MemoryRow) => { write = { kind: "update", values }; return chain; },
            eq: (col: string, value: unknown) => { filters.push((r) => same(read(r, col), value)); return chain; },
            neq: (col: string, value: unknown) => { filters.push((r) => !same(read(r, col), value)); return chain; },
            is: (col: string, value: unknown) => { filters.push((r) => same(read(r, col), value)); return chain; },
            not: (col: string, _op: string, value: unknown) => { filters.push((r) => !same(read(r, col), value)); return chain; },
            in: (col: string, values: unknown[]) => { filters.push((r) => values.includes(read(r, col))); return chain; },
            gt: (col: string, value: string) => { filters.push((r) => String(read(r, col)) > value); return chain; },
            gte: (col: string, value: string) => { filters.push((r) => String(read(r, col)) >= value); return chain; },
            order: (col: string) => { newestFirst = col; return chain; },
            limit: (n: number) => { limit = n; return chain; },
            returns: () => chain,
            single: () => one(true),
            maybeSingle: () => one(false),
            then: <T>(resolve: (value: ReturnType<typeof run>) => T, reject?: (reason: unknown) => T) =>
                Promise.resolve().then(run).then(resolve, reject),
        };
        return chain;
    }
}
