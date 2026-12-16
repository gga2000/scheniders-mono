import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest } from "@/lib/api-auth";
import {
  takeBackCandidates,
  timelineCutoff,
  toTimelineEntries,
  withTakeBack,
  withinCutoff,
  type LogRow,
  type NoteRow,
  type WalletRow,
} from "@/lib/shop-timeline";
import { notAnId } from "@/lib/route-id";
import { readStaffProfiles, staffNames } from "@/lib/staff-names";
import { GIFT_KINDS } from "@/lib/gift-words";

/** A gift row's own columns. */
const giftColumnsSchema = z.object({
  id: z.string(),
  gift_kind: z.enum(GIFT_KINDS),
  gift_days: z.number().int(),
  gift_worth_iqd: z.number(),
  gift_until: z.string(),
});

/** Rows read from each table per page. */
const PAGE = 100;

/**
 * One dated list for a shop: wallet rows, logged staff and support steps, and
 * notes, newest first. `before` (a time the last page returned) reads the next
 * page. Read: every active admin, like the shop page itself.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;
  const beforeParam = new URL(request.url).searchParams.get("before");
  const before = beforeParam && !Number.isNaN(Date.parse(beforeParam)) ? beforeParam : null;

  const supabase = createAdminClient();
  const page = <T extends { lt: (column: string, value: string) => T }>(query: T): T =>
    before ? query.lt("created_at", before) : query;

  const [wallet, logs, notes] = await Promise.all([
    page(
      supabase
        .from("wallet_transactions")
        .select("id, type, amount_iqd, balance_after_iqd, description, reference_id, created_by, created_at")
        .eq("tenant_id", id),
    )
      .order("created_at", { ascending: false })
      .limit(PAGE),
    page(
      supabase
        .from("admin_activity_logs")
        .select("id, admin_user_id, admin_label, actor_email, action, details, created_at")
        .eq("tenant_id", id),
    )
      .order("created_at", { ascending: false })
      .limit(PAGE),
    page(
      supabase
        .from("admin_notes")
        .select("id, admin_user_id, admin_label, content, created_at")
        .eq("tenant_id", id),
    )
      .order("created_at", { ascending: false })
      .limit(PAGE),
  ]);

  for (const result of [wallet, logs, notes]) {
    if (result.error) {
      console.error("[merchants/timeline] read failed:", id, result.error.message);
      return NextResponse.json({ error: "Could not load the timeline." }, { status: 500 });
    }
  }

  const logRows = (logs.data ?? []) as LogRow[];
  const noteRows = (notes.data ?? []) as NoteRow[];

  // Free days as gift rows (20261129225951): their days, worth and end are read
  // only when the page has one, so the timeline reads the same before those
  // columns exist.
  let walletRows = (wallet.data ?? []) as WalletRow[];
  const giftIds = walletRows.filter((row) => row.type === "gift").map((row) => row.id);
  if (giftIds.length > 0) {
    const gifts = await supabase
      .from("wallet_transactions")
      .select("id, gift_kind, gift_days, gift_worth_iqd, gift_until")
      .in("id", giftIds);
    const parsed = gifts.error ? null : z.array(giftColumnsSchema).safeParse(gifts.data);
    if (!parsed?.success) {
      console.error("[merchants/timeline] gifts read failed:", id, gifts.error?.message ?? parsed?.error.message);
      return NextResponse.json({ error: "Could not load the timeline." }, { status: 500 });
    }
    const byId = new Map(parsed.data.map((gift) => [gift.id, gift]));
    walletRows = walletRows.map((row) => {
      const gift = byId.get(row.id);
      return gift
        ? { ...row, gift: { kind: gift.gift_kind, days: gift.gift_days, worth_iqd: gift.gift_worth_iqd, until: gift.gift_until } }
        : row;
    });
  }

  let names: Map<string, string>;
  try {
    names = staffNames(
      await readStaffProfiles(supabase, [
        ...walletRows.map((row) => row.created_by),
        ...logRows.map((row) => row.admin_user_id),
        ...noteRows.map((row) => row.admin_user_id),
      ]),
    );
  } catch (error) {
    console.error("[merchants/timeline] names failed:", id, error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not load the timeline." }, { status: 500 });
  }

  // Money added by hand in the last half hour may still be taken back (package 3, idea 7).
  const candidates = takeBackCandidates(walletRows, new Date());
  let takenBack = new Set<string>();
  if (candidates.length > 0) {
    const done = await supabase
      .from("wallet_transactions")
      .select("reference_id")
      .eq("tenant_id", id)
      .in(
        "reference_id",
        candidates.map((row) => `take_back:${row.id}`),
      );
    if (done.error) {
      console.error("[merchants/timeline] take-back read failed:", id, done.error.message);
      return NextResponse.json({ error: "Could not load the timeline." }, { status: 500 });
    }
    takenBack = new Set((done.data ?? []).map((row) => String(row.reference_id).slice("take_back:".length)));
  }

  const cutoff = timelineCutoff([walletRows, logRows, noteRows], PAGE);
  const entries = withTakeBack(
    withinCutoff(toTimelineEntries({ wallet: walletRows, logs: logRows, notes: noteRows, names }), cutoff),
    candidates,
    takenBack,
  );

  return NextResponse.json({ entries, nextBefore: cutoff });
}
