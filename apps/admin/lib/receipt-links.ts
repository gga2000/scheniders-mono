import type { createAdminClient } from "@/lib/admin-supabase";
import { receiptKind } from "@/lib/topup-queue";

/** How long a receipt link stays valid once the page has loaded it. */
const RECEIPT_URL_SECONDS = 15 * 60;

type Linked<Row> = Omit<Row, "receipt_path"> & { receipt_url: string | null; receipt_kind: "image" | "pdf" };

/** Each row with a short-lived link to its file in the private bucket, in place of its storage path. */
export async function withReceiptLinks<Row extends { receipt_path: string | null }>(
  supabase: ReturnType<typeof createAdminClient>,
  rows: Row[],
): Promise<Linked<Row>[]> {
  const paths = rows.flatMap((row) => row.receipt_path ?? []);
  const urlByPath = new Map<string, string>();
  if (paths.length > 0) {
    const { data, error } = await supabase.storage.from("wallet-receipts").createSignedUrls(paths, RECEIPT_URL_SECONDS);
    if (error) throw error;
    // A file that is gone comes back without a link.
    for (const { path, signedUrl } of data) if (path && signedUrl) urlByPath.set(path, signedUrl);
  }
  return rows.map(({ receipt_path, ...row }) => ({
    ...row,
    receipt_url: (receipt_path && urlByPath.get(receipt_path)) || null,
    receipt_kind: receiptKind(receipt_path ?? ""),
  }));
}
