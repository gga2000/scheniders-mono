import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/activity-logger";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest, requireAdminPermission } from "@/lib/api-auth";
import { GOAL_KEY, goalSchema } from "@/lib/grow";
import { readPayingGoal } from "@/lib/grow-server";

export const dynamic = "force-dynamic";

/**
 * The paying-shops goal (build plan idea 22): a target and a day Ali sets.
 *   GET — any active admin: the Dashboard's goal line reads it, with today's
 *         paying count and the count four weeks ago for the pace.
 *   PUT — super admin only ("update_settings"): set it, or hide it from the
 *         Dashboard.
 */
export async function GET(request: NextRequest) {
  const admin = await requireAdminFromRequest(request);
  if (admin instanceof NextResponse) return admin;

  try {
    const [goal, counts] = await Promise.all([readPayingGoal(), createAdminClient().rpc("admin_grow_board")]);
    if (counts.error) throw counts.error;
    const board = counts.data as { paying_now: number; paying_4w_ago: number };
    return NextResponse.json({ goal, paying_now: board.paying_now, paying_4w_ago: board.paying_4w_ago });
  } catch (error) {
    console.error("Paying goal GET error:", error);
    return NextResponse.json({ error: "Failed to load the goal" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const admin = await requireAdminPermission(request, "update_settings");
  if (admin instanceof NextResponse) return admin;

  const parsed = goalSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Give a number of shops and a day." }, { status: 400 });

  try {
    const { error } = await createAdminClient().from("admin_settings").upsert(
      { key: GOAL_KEY, value: parsed.data, updated_by: admin.user.id, updated_at: new Date().toISOString() },
      { onConflict: "key" },
    );
    if (error) throw error;
    await logAdminAction(admin, "paying_goal_set", { details: parsed.data });
    return NextResponse.json({ goal: parsed.data });
  } catch (error) {
    console.error("Paying goal PUT error:", error);
    return NextResponse.json({ error: "Failed to save the goal" }, { status: 500 });
  }
}
