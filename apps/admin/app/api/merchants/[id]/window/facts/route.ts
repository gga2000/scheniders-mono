import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest } from "@/lib/api-auth";
import { notAnId } from "@/lib/route-id";
import { readStaffProfiles, staffNames } from "@/lib/staff-names";
import { HAND_TOP_UP, TAKE_BACK_WINDOW_MS } from "@/lib/shop-timeline";
import { CALL_EDIT_MINUTES, WindowFactsDbSchema, type MyRecentCall, type TakeBack, type WindowFacts } from "@/lib/shop-window-facts";

export const dynamic = "force-dynamic";

const lastCallSchema = z.object({
  id: z.string().uuid(),
  admin_id: z.string().uuid(),
  outcome: z.enum(["done", "no_answer", "later"]),
  note: z.string(),
  created_at: z.string(),
  task: z.object({ kind: z.string(), due_at: z.string() }).nullable(),
});

const topUpSchema = z.object({
  id: z.string().uuid(),
  amount_iqd: z.number(),
  created_by: z.string().uuid().nullable(),
  created_at: z.string(),
});

const FAILED = "Could not load this shop's facts.";

/**
 * GET: the shop window's four facts (wallet days, owner last seen, receipt
 * waiting, open chat) from admin_shop_window_facts, plus two steps that only
 * last minutes: the reader's own call they may still change (10 minutes,
 * only while it is the shop's latest) and money added by hand that may still
 * be taken back (30 minutes). Read: every active admin, like the window.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  const supabase = createAdminClient();
  const now = Date.now();
  const [facts, lastCall, topUps] = await Promise.all([
    supabase.rpc("admin_shop_window_facts", { _tenant_id: id }),
    supabase
      .from("support_calls")
      .select("id, admin_id, outcome, note, created_at, task:support_tasks(kind, due_at)")
      .eq("tenant_id", id)
      .order("created_at", { ascending: false })
      .limit(1),
    supabase
      .from("wallet_transactions")
      .select("id, amount_iqd, created_by, created_at")
      .eq("tenant_id", id)
      .eq("type", "topup")
      .like("reference_id", `${HAND_TOP_UP}%`)
      .gte("created_at", new Date(now - TAKE_BACK_WINDOW_MS).toISOString())
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  if (facts.error || lastCall.error || topUps.error) {
    console.error("[window/facts] read failed:", id, facts.error?.message ?? lastCall.error?.message ?? topUps.error?.message);
    return NextResponse.json({ error: FAILED }, { status: 500 });
  }
  if (facts.data === null) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = WindowFactsDbSchema.safeParse(facts.data);
  if (!parsed.success) {
    console.error("[window/facts] unexpected answer:", id, parsed.error.message);
    return NextResponse.json({ error: FAILED }, { status: 500 });
  }

  let myRecentCall: MyRecentCall | null = null;
  const call = lastCallSchema.safeParse((lastCall.data ?? [])[0] ?? null);
  if (call.success && call.data.admin_id === auth.user.id && now - Date.parse(call.data.created_at) < CALL_EDIT_MINUTES * 60_000) {
    myRecentCall = {
      id: call.data.id,
      outcome: call.data.outcome,
      note: call.data.note,
      created_at: call.data.created_at,
      call_back_at: call.data.task?.kind === "staff_call_back" ? call.data.task.due_at : null,
    };
  }

  let takeBack: TakeBack | null = null;
  const topUp = topUpSchema.safeParse((topUps.data ?? [])[0] ?? null);
  if (topUp.success && topUp.data.created_by) {
    const [done, profiles] = await Promise.all([
      supabase.from("wallet_transactions").select("id").eq("tenant_id", id).eq("reference_id", `take_back:${topUp.data.id}`).limit(1),
      // Only the "by Ali" beside the amount: a failed name read shows the amount without it, never someone else's name.
      readStaffProfiles(supabase, [topUp.data.created_by]).catch(() => null),
    ]);
    if (done.error) {
      console.error("[window/facts] take-back read failed:", id, done.error.message);
      return NextResponse.json({ error: FAILED }, { status: 500 });
    }
    if ((done.data ?? []).length === 0) {
      takeBack = {
        tx_id: topUp.data.id,
        amount_iqd: topUp.data.amount_iqd,
        at: topUp.data.created_at,
        by: profiles ? (staffNames(profiles).get(topUp.data.created_by) ?? null) : null,
      };
    }
  }

  const body: WindowFacts = { ...parsed.data, my_recent_call: myRecentCall, take_back: takeBack };
  return NextResponse.json(body);
}
