import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { receiptReaderHasKey } from "@/lib/receipt-reader";
import { readerModeSchema, receiptReadsRowsSchema, withLinks } from "@/lib/receipt-reads";

export const dynamic = "force-dynamic";

/** How long a receipt link stays valid once the page has loaded it. */
const RECEIPT_URL_SECONDS = 15 * 60;

/** GET: the reader's switch, what it read on each waiting receipt, and the ones that wait for a second look. */
export async function GET(request: NextRequest) {
  const auth = await requireAdminPermission(request, "check_payments");
  if (auth instanceof NextResponse) return auth;

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc("admin_receipt_reads");
    if (error) throw error;
    const { mode, full, reads } = receiptReadsRowsSchema.parse(data);
    const urlByPath = new Map<string | null, string>();
    if (reads.length > 0) {
      const signed = await supabase.storage
        .from("wallet-receipts")
        .createSignedUrls(reads.map((read) => read.receipt_path), RECEIPT_URL_SECONDS);
      if (signed.error) throw signed.error;
      for (const link of signed.data) urlByPath.set(link.path, link.signedUrl);
    }
    return NextResponse.json({ mode, full, has_key: receiptReaderHasKey(), reads: withLinks(reads, urlByPath) });
  } catch (error) {
    console.error("[receipt-reads] read failed:", error);
    return NextResponse.json({ error: "Failed to load what was read off the receipts" }, { status: 500 });
  }
}

/** PUT {mode}: off, read, or credit. Super admins: money added by itself is added in their name. */
export async function PUT(request: NextRequest) {
  const auth = await requireAdminPermission(request, "top_up_wallet");
  if (auth instanceof NextResponse) return auth;

  const parsed = readerModeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Send { mode: off, read or credit }" }, { status: 400 });
  if (parsed.data.mode !== "off" && !receiptReaderHasKey()) {
    return NextResponse.json({ error: "The Claude key is not set yet, so nothing can be read" }, { status: 409 });
  }
  const { error } = await createAdminClient().rpc("admin_receipt_reader_set", { p_admin_id: auth.user.id, p_mode: parsed.data.mode });
  if (error) {
    console.error("[receipt-reads] switch failed:", error.message);
    return NextResponse.json({ error: "The switch did not change. Try again." }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
