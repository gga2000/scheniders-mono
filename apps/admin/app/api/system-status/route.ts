import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest } from "@/lib/api-auth";
import { signalsSchema } from "@/lib/system-status";
import { boardSchema, type StatusAnswer } from "@/lib/system-status-board";

export const dynamic = "force-dynamic";

/**
 * GET /api/system-status: what «System status» draws. The last 24 hours of
 * checks per part, this month's share up, the latest red stretches, the
 * parts off on purpose, and today's orders for the dark band. Any staff
 * member may read it: it names no shop and no money.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;

  try {
    const db = createAdminClient();
    const now = new Date().toISOString();
    const [board, signals] = await Promise.all([
      db.rpc("system_status_board", { p_now: now }),
      db.rpc("system_status_signals", { p_now: now }),
    ]);
    if (board.error) throw board.error;
    if (signals.error) throw signals.error;
    const answer: StatusAnswer = {
      board: boardSchema.parse(board.data),
      orders: signalsSchema.parse(signals.data).orders,
      now,
    };
    return NextResponse.json(answer);
  } catch (error) {
    console.error("System status API error:", error);
    return NextResponse.json({ error: "Failed to load the system status" }, { status: 500 });
  }
}
