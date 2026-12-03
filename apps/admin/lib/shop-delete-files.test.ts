import { describe, expect, it } from "vitest";
import type { createAdminClient } from "./admin-supabase";
import { MAX_TRIES, removeDeletedShopFiles } from "./shop-delete-files";

/*
 * A deleted shop's files are queued by the database and removed here through
 * the Storage API (the database may not delete a stored file itself). A file
 * that fails stays queued with one more try, so the hourly job tries again.
 */

type Queued = { bucket_id: string; name: string; deleted_tenant_id: string; tries: number; last_error: string | null; queued_at: string };
type Filter = (row: Queued) => boolean;

/** The queue table and the Storage API, as far as the file removal uses them. */
function fakeClient(queue: Queued[], failingBuckets: Set<string> = new Set()) {
  const removedCalls: Array<{ bucket: string; names: string[] }> = [];

  function from(table: string) {
    if (table !== "staff_shop_delete_files") throw new Error(`unexpected table ${table}`);
    const filters: Filter[] = [];
    let mode: "select" | "count" | "delete" | { update: Partial<Queued> } = "select";
    let limit = Infinity;
    const builder = {
      select: (_columns: string, options?: { count?: string; head?: boolean }) => {
        if (options?.head) mode = "count";
        return builder;
      },
      delete: () => {
        mode = "delete";
        return builder;
      },
      update: (values: Partial<Queued>) => {
        mode = { update: values };
        return builder;
      },
      eq: (column: keyof Queued, value: unknown) => {
        filters.push((row) => row[column] === value);
        return builder;
      },
      in: (column: keyof Queued, values: unknown[]) => {
        filters.push((row) => values.includes(row[column]));
        return builder;
      },
      lt: (column: "tries", value: number) => {
        filters.push((row) => row[column] < value);
        return builder;
      },
      gte: (column: "tries", value: number) => {
        filters.push((row) => row[column] >= value);
        return builder;
      },
      order: () => builder,
      limit: (count: number) => {
        limit = count;
        return builder;
      },
      then: (resolve: (answer: { data: unknown; error: null; count: number | null }) => void) => {
        const hits = queue.filter((row) => filters.every((filter) => filter(row)));
        if (mode === "count") return resolve({ data: null, error: null, count: hits.length });
        if (mode === "delete") {
          for (const hit of hits) queue.splice(queue.indexOf(hit), 1);
          return resolve({ data: null, error: null, count: null });
        }
        if (typeof mode === "object") {
          for (const hit of hits) Object.assign(hit, mode.update);
          return resolve({ data: null, error: null, count: null });
        }
        return resolve({ data: hits.slice(0, limit).map((row) => ({ ...row })), error: null, count: null });
      },
    };
    return builder;
  }

  const storage = {
    from: (bucket: string) => ({
      remove: async (names: string[]) => {
        removedCalls.push({ bucket, names });
        return failingBuckets.has(bucket)
          ? { data: null, error: { message: "storage is down" } }
          : { data: names.map((name) => ({ name })), error: null };
      },
    }),
  };

  return { client: { from, storage } as unknown as ReturnType<typeof createAdminClient>, removedCalls };
}

const file = (bucket: string, name: string, tenant = "t1", tries = 0): Queued => ({
  bucket_id: bucket,
  name,
  deleted_tenant_id: tenant,
  tries,
  last_error: null,
  queued_at: "2026-12-03T21:00:00Z",
});

describe("removeDeletedShopFiles", () => {
  it("removes one shop's files bucket by bucket, and takes them off the queue", async () => {
    const queue = [file("product-images", "t1/a.jpg"), file("receipts", "t1/r.jpg"), file("product-images", "t2/b.jpg", "t2")];
    const { client, removedCalls } = fakeClient(queue);

    expect(await removeDeletedShopFiles(client, { tenantId: "t1", limit: 1000 })).toEqual({ removed: 2, left: 0, stuck: 0 });
    expect(removedCalls).toEqual([
      { bucket: "product-images", names: ["t1/a.jpg"] },
      { bucket: "receipts", names: ["t1/r.jpg"] },
    ]);
    // Another deleted shop's file waits for its own turn.
    expect(queue.map((row) => row.name)).toEqual(["t2/b.jpg"]);
  });

  it("sends at most 100 names per call", async () => {
    const queue = Array.from({ length: 250 }, (_, i) => file("product-images", `t1/${i}.jpg`));
    const { client, removedCalls } = fakeClient(queue);

    expect(await removeDeletedShopFiles(client, { limit: 1000 })).toEqual({ removed: 250, left: 0, stuck: 0 });
    expect(removedCalls.map((call) => call.names.length)).toEqual([100, 100, 50]);
  });

  it("keeps a file that failed, with one more try and what the Storage API said", async () => {
    const queue = [file("receipts", "t1/r.jpg"), file("product-images", "t1/a.jpg")];
    const { client } = fakeClient(queue, new Set(["receipts"]));

    expect(await removeDeletedShopFiles(client, { tenantId: "t1", limit: 1000 })).toEqual({ removed: 1, left: 1, stuck: 0 });
    expect(queue).toEqual([{ ...file("receipts", "t1/r.jpg"), tries: 1, last_error: "storage is down" }]);
  });

  it("stops trying a file after its last try, and counts it for a person", async () => {
    const queue = [file("receipts", "t1/r.jpg", "t1", MAX_TRIES - 1), file("receipts", "t1/old.jpg", "t1", MAX_TRIES)];
    const { client, removedCalls } = fakeClient(queue, new Set(["receipts"]));

    expect(await removeDeletedShopFiles(client, { limit: 1000 })).toEqual({ removed: 0, left: 0, stuck: 2 });
    // The file past its last try is not sent again.
    expect(removedCalls).toEqual([{ bucket: "receipts", names: ["t1/r.jpg"] }]);
  });

  it("removes no more than the limit in one run, and says how many are left", async () => {
    const queue = Array.from({ length: 5 }, (_, i) => file("product-images", `t1/${i}.jpg`));
    const { client } = fakeClient(queue);

    expect(await removeDeletedShopFiles(client, { limit: 3 })).toEqual({ removed: 3, left: 2, stuck: 0 });
  });
});
