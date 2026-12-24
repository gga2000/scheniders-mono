import { NextRequest, NextResponse } from "next/server";
import { requireAdminFromRequest } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/admin-supabase";
import { readStaffProfiles, staffNames } from "@/lib/staff-names";
import { readShopStopFacts } from "@/lib/shop-stop-read";
import { DESK_PAGE_SIZE, deskAnswerSchema, deskQuerySchema, type DeskAnswer } from "@/lib/subscription-desk";

/**
 * Merchants > Subscriptions: the numbers bar, a count per money state and one
 * page of shops, most urgent first. Counted and ordered in the database
 * (admin_subscription_desk). A failed read or an answer in the wrong shape
 * answers 500: the screen says it could not load, it never draws zeros.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;

  const asked = deskQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!asked.success) {
    const where = asked.error.issues[0]?.path.join(".") || "query";
    return NextResponse.json({ error: `The list cannot be read with this "${where}"` }, { status: 400 });
  }
  const { state, plan, search, page } = asked.data;

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc("admin_subscription_desk", {
      _state: state ?? null,
      _search: search || null,
      _plan: plan ?? null,
      _limit: DESK_PAGE_SIZE,
      _offset: (page - 1) * DESK_PAGE_SIZE,
    });
    if (error) throw new Error(`admin_subscription_desk failed: ${error.message}`);
    const parsed = deskAnswerSchema.safeParse(data);
    if (!parsed.success) {
      const where = parsed.error.issues[0]?.path.join(".") || "root";
      throw new Error(`admin_subscription_desk returned an answer this app cannot read (at ${where})`);
    }

    // The shop's named staff member, by the name their steps show.
    const [profiles, stopFacts] = await Promise.all([
      readStaffProfiles(supabase, parsed.data.shops.map((s) => s.owner_admin_id)),
      readShopStopFacts(supabase, parsed.data.shops.map((s) => s.id)),
    ]);
    const names = staffNames(profiles);
    const answer: DeskAnswer = {
      ...parsed.data,
      shops: parsed.data.shops.map((s) => ({
        ...s,
        owner_name: s.owner_admin_id ? (names.get(s.owner_admin_id) ?? null) : null,
        stop_facts: stopFacts?.get(s.id) ?? null,
      })),
      page,
      limit: DESK_PAGE_SIZE,
    };
    return NextResponse.json(answer);
  } catch (error) {
    console.error("Subscription desk API error:", error);
    return NextResponse.json({ error: "Failed to read the subscriptions" }, { status: 500 });
  }
}
