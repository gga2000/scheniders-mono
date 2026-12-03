import type { createAdminClient } from "./admin-supabase";

/*
 * The files of a deleted shop. The database cannot remove a stored file
 * itself (storage.objects refuses a plain DELETE), so admin_delete_shop
 * queues every file of the shop in staff_shop_delete_files, and this removes
 * them through the Storage API: right after the delete, and each hour for any
 * left (the hourly job). A file that fails keeps its row, with one more try
 * and what the Storage API said; after MAX_TRIES it waits for a person, and
 * the hourly job sends it to Sentry.
 */

type Admin = ReturnType<typeof createAdminClient>;

const QUEUE = "staff_shop_delete_files";
/** Files per Storage API call. */
const CHUNK = 100;
/** Tries before a file waits for a person. */
export const MAX_TRIES = 5;

type Queued = { bucket_id: string; name: string; tries: number };

export type FilesRemoved = {
  removed: number;
  /** Files still queued (for this shop, when one was named), still being tried. */
  left: number;
  /** Files that failed MAX_TRIES times: a person has to look. */
  stuck: number;
};

/**
 * Remove up to `limit` queued files, oldest first: for one deleted shop when
 * `tenantId` is given, otherwise for every deleted shop.
 */
export async function removeDeletedShopFiles(
  supabase: Admin,
  { tenantId, limit }: { tenantId?: string; limit: number },
): Promise<FilesRemoved> {
  let read = supabase.from(QUEUE).select("bucket_id, name, tries").lt("tries", MAX_TRIES);
  if (tenantId) read = read.eq("deleted_tenant_id", tenantId);
  const { data, error } = await read.order("queued_at").order("name").limit(limit);
  if (error) throw error;
  const rows = (data ?? []) as Queued[];

  let removed = 0;
  for (const [bucket, files] of byBucket(rows)) {
    for (let start = 0; start < files.length; start += CHUNK) {
      const chunk = files.slice(start, start + CHUNK);
      const names = chunk.map((file) => file.name);
      // A file that is gone already is not an error: remove() answers without it.
      const { error: removeError } = await supabase.storage.from(bucket).remove(names);
      if (removeError) {
        await countFailedTry(supabase, bucket, chunk, removeError.message);
        continue;
      }
      const { error: doneError } = await supabase.from(QUEUE).delete().eq("bucket_id", bucket).in("name", names);
      if (doneError) throw doneError;
      removed += chunk.length;
    }
  }

  const [left, stuck] = await Promise.all([countQueued(supabase, tenantId, false), countQueued(supabase, tenantId, true)]);
  return { removed, left, stuck };
}

function byBucket(rows: Queued[]): Map<string, Queued[]> {
  const buckets = new Map<string, Queued[]>();
  for (const row of rows) buckets.set(row.bucket_id, [...(buckets.get(row.bucket_id) ?? []), row]);
  return buckets;
}

/** One more try on each file of a failed call, with what the Storage API said. */
async function countFailedTry(supabase: Admin, bucket: string, files: Queued[], message: string) {
  const byTries = new Map<number, string[]>();
  for (const file of files) byTries.set(file.tries, [...(byTries.get(file.tries) ?? []), file.name]);
  for (const [tries, names] of byTries) {
    const { error } = await supabase
      .from(QUEUE)
      .update({ tries: tries + 1, last_error: message.slice(0, 500) })
      .eq("bucket_id", bucket)
      .in("name", names);
    if (error) throw error;
  }
}

async function countQueued(supabase: Admin, tenantId: string | undefined, stuck: boolean): Promise<number> {
  let read = supabase.from(QUEUE).select("name", { count: "exact", head: true });
  read = stuck ? read.gte("tries", MAX_TRIES) : read.lt("tries", MAX_TRIES);
  if (tenantId) read = read.eq("deleted_tenant_id", tenantId);
  const { count, error } = await read;
  if (error) throw error;
  return count ?? 0;
}
