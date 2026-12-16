import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { readPayingGoal } from "@/lib/grow-server";

export const dynamic = "force-dynamic";

/**
 * «Grow» (build plan package 6): the paying-shops goal, the open shops a
 * message can go to, where shops come from, and the last messages. Super
 * admins only ("update_settings"), like every write on the page.
 */
export async function GET(request: NextRequest) {
  const admin = await requireAdminPermission(request, "update_settings");
  if (admin instanceof NextResponse) return admin;

  try {
    const [board, goal] = await Promise.all([createAdminClient().rpc("admin_grow_board"), readPayingGoal()]);
    if (board.error) throw board.error;
    return NextResponse.json({ ...(board.data as Record<string, unknown>), goal });
  } catch (error) {
    console.error("Grow board error:", error);
    return NextResponse.json({ error: "Failed to load the Grow page" }, { status: 500 });
  }
}
