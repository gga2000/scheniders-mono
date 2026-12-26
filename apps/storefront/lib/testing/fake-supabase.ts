// =====================================================================
// In-memory PostgREST double for server-side money tests
// =====================================================================
// The checkout and the upsell route decide what a shopper pays, so their
// tests need to exercise the real query chains — including the tenant
// filters — rather than a stub that returns the same rows whatever is
// asked. This double APPLIES `eq` / `in` / `is` / `not is` filters to the
// rows it holds, so a row belonging to another tenant is only invisible if
// the code under test actually scoped its query. `update` mutates the held
// rows (bumping `version` like the orders BEFORE UPDATE trigger does), so
// optimistic-concurrency paths behave as they would against Postgres.
//
// Test-only: nothing in the app imports this file.
// =====================================================================

import { hasFeature, type PlanSubject } from "@scheniders/shared/plan-features";
import type { createSupabaseServiceClient } from "@/lib/supabase/server";

export type Row = Record<string, unknown>;

interface Result {
  data: unknown;
  /** `code` is the SQLSTATE / PostgREST code a real error carries, `hint` a trigger's own. */
  error: { message: string; code?: string; hint?: string } | null;
}

export interface RpcCall {
  fn: string;
  args: Row;
}

export interface WriteCall {
  table: string;
  op: "update" | "insert" | "delete";
  payload: Row;
  matched: number;
}

export interface FakeSupabaseOptions {
  /** Tables whose reads fail, to exercise fail-closed paths. */
  failingTables?: string[];
  /** Return value per RPC name; defaults to `{ data: null, error: null }`. */
  rpc?: Record<string, (args: Row) => Result>;
  /** Runs just before an update matches rows — lets a test model another
   *  writer changing the row between the code's read and its write. */
  beforeUpdate?: (table: string, tables: Record<string, Row[]>) => void;
  /** A trigger's no: what this insert, update or delete fails with, or null. */
  refuseWrite?: (table: string, op: WriteCall["op"]) => Result["error"];
}

export interface FakeSupabase {
  tables: Record<string, Row[]>;
  rpcCalls: RpcCall[];
  writes: WriteCall[];
  client: ReturnType<typeof createSupabaseServiceClient>;
}

/** Numbers as numbers; strings as timestamps when both parse, else as text. */
function compare(a: unknown, b: string | number): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  const as = String(a);
  const bs = String(b);
  const at = Date.parse(as);
  const bt = Date.parse(bs);
  if (!Number.isNaN(at) && !Number.isNaN(bt)) return at - bt;
  return as < bs ? -1 : as > bs ? 1 : 0;
}

export function createFakeSupabase(
  tables: Record<string, Row[]>,
  options: FakeSupabaseOptions = {},
): FakeSupabase {
  const rpcCalls: RpcCall[] = [];
  const writes: WriteCall[] = [];

  function from(table: string) {
    const predicates: Array<(r: Row) => boolean> = [];
    let op: "select" | "update" | "insert" | "upsert" | "delete" = "select";
    let payload: Row = {};
    let upsertRows: Row[] = [];
    let conflictCols: string[] = [];
    let page: [from: number, to: number] | undefined;

    const matching = (): Row[] =>
      (tables[table] ?? []).filter((r) => predicates.every((p) => p(r)));

    const run = (): Result => {
      if (options.failingTables?.includes(table)) {
        return { data: null, error: { message: `${table} unavailable` } };
      }
      const refused = op === "select" || op === "upsert" ? null : options.refuseWrite?.(table, op);
      if (refused) return { data: null, error: refused };
      if (op === "insert") {
        const list = tables[table] ?? (tables[table] = []);
        list.push({ ...payload });
        writes.push({ table, op, payload, matched: 1 });
        return { data: [payload], error: null };
      }
      if (op === "upsert") {
        // ignoreDuplicates: a row matching the conflict columns stays as it is.
        const list = tables[table] ?? (tables[table] = []);
        const added: Row[] = [];
        for (const row of upsertRows) {
          const clash = list.some((r) => conflictCols.length > 0 && conflictCols.every((c) => r[c] === row[c]));
          if (clash) continue;
          list.push({ ...row });
          added.push(row);
          writes.push({ table, op: "insert", payload: row, matched: 1 });
        }
        return { data: added, error: null };
      }
      if (op === "update") options.beforeUpdate?.(table, tables);
      const rows = matching();
      if (op === "update") {
        for (const r of rows) {
          Object.assign(r, payload);
          if (typeof r.version === "number") r.version += 1;
        }
        writes.push({ table, op, payload, matched: rows.length });
      }
      if (op === "delete") {
        const list = tables[table] ?? [];
        for (const r of rows) list.splice(list.indexOf(r), 1);
        writes.push({ table, op, payload: {}, matched: rows.length });
      }
      const answered = page ? rows.slice(page[0], page[1] + 1) : rows;
      return { data: answered.map((r) => ({ ...r })), error: null };
    };

    const chain = {
      select: () => chain,
      order: () => chain,
      limit: () => chain,
      range: (from: number, to: number) => {
        page = [from, to];
        return chain;
      },
      eq: (col: string, value: unknown) => {
        predicates.push((r) => r[col] === value);
        return chain;
      },
      in: (col: string, values: readonly unknown[]) => {
        predicates.push((r) => values.includes(r[col]));
        return chain;
      },
      // Range filters on ISO timestamps and numbers (bookings ahead).
      lt: (col: string, value: string | number) => {
        predicates.push((r) => compare(r[col], value) < 0);
        return chain;
      },
      gt: (col: string, value: string | number) => {
        predicates.push((r) => compare(r[col], value) > 0);
        return chain;
      },
      is: (col: string, value: unknown) => {
        predicates.push((r) => (r[col] ?? null) === value);
        return chain;
      },
      not: (col: string, operator: string, value: unknown) => {
        if (operator !== "is") throw new Error(`fake-supabase: unsupported not.${operator}`);
        predicates.push((r) => (r[col] ?? null) !== value);
        return chain;
      },
      update: (values: Row) => {
        op = "update";
        payload = values;
        return chain;
      },
      insert: (values: Row) => {
        op = "insert";
        payload = values;
        return chain;
      },
      delete: () => {
        op = "delete";
        return chain;
      },
      upsert: (values: Row | Row[], opts?: { onConflict?: string }) => {
        op = "upsert";
        upsertRows = Array.isArray(values) ? values : [values];
        conflictCols = (opts?.onConflict ?? "").split(",").map((c) => c.trim()).filter(Boolean);
        return chain;
      },
      maybeSingle: (): Promise<Result> => {
        const res = run();
        if (res.error) return Promise.resolve(res);
        const rows = res.data as Row[];
        return Promise.resolve({ data: rows[0] ?? null, error: null });
      },
      single: (): Promise<Result> => {
        const res = run();
        if (res.error) return Promise.resolve(res);
        const rows = res.data as Row[];
        return Promise.resolve(
          rows.length === 1
            ? { data: rows[0], error: null }
            : { data: null, error: { message: "expected one row" } },
        );
      },
      then: <T>(resolve: (value: Result) => T, reject?: (reason: unknown) => T) =>
        Promise.resolve(run()).then(resolve, reject),
    };
    return chain;
  }

  /**
   * Read-only database functions, answered from the held rows as the SQL
   * does by default. They are reads, so they are not kept in rpcCalls (the
   * record of writes); a test can still replace one through options.rpc.
   *   tenant_offers_allowed: the shop's plan has the "offers" switch (a
   *   trial counts as Team), as plan_features ships it, with no tool try.
   *   customer_credit_left: no sorry credit waits on the number.
   */
  const reads: Record<string, (args: Row) => Result> = {
    customer_credit_left: () => ({ data: 0, error: null }),
    tenant_offers_allowed: (args) => {
      if (options.failingTables?.includes("tenants")) return { data: null, error: { message: "tenants unavailable" } };
      const shop = (tables.tenants ?? []).find((r) => r.id === args.p_tenant_id);
      if (!shop) return { data: false, error: null };
      const subject: PlanSubject = {
        plan: typeof shop.plan === "string" ? shop.plan : null,
        status: typeof shop.status === "string" ? shop.status : null,
        is_demo: shop.is_demo === true,
      };
      return { data: hasFeature(subject, "offers"), error: null };
    },
  };

  function rpc(fn: string, args: Row): Promise<Result> {
    const read = options.rpc?.[fn] ? undefined : reads[fn];
    if (read) return Promise.resolve(read(args));
    rpcCalls.push({ fn, args });
    const handler = options.rpc?.[fn];
    return Promise.resolve(handler ? handler(args) : { data: null, error: null });
  }

  // The double implements the slice of the client the server code uses; the
  // cast is confined here so no test needs its own.
  const client = { from, rpc } as unknown as ReturnType<typeof createSupabaseServiceClient>;
  return { tables, rpcCalls, writes, client };
}
