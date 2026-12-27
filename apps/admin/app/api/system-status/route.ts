import { NextRequest, NextResponse } from "next/server";
import { storeAddress } from "@scheniders/shared/store-address";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest } from "@/lib/api-auth";
import { gatesSchema } from "@/lib/build-gates";
import { signalsSchema } from "@/lib/system-status";
import { boardSchema, type StatusAnswer } from "@/lib/system-status-board";

export const dynamic = "force-dynamic";

/**
 * GET /api/system-status: what «System status» draws. The last 24 hours of
 * checks per part, this month's share up, the latest red stretches, the
 * parts not watched, today's orders for the dark band, the demo store to try
 * an order in, and the counts the waiting ideas wait for. Any staff member
 * may read it: it names no customer's shop and no money.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;

  try {
    const db = createAdminClient();
    const now = new Date().toISOString();
    const [board, signals, gates] = await Promise.all([
      db.rpc("system_status_board", { p_now: now }),
      db.rpc("system_status_signals", { p_now: now }),
      db.rpc("admin_build_gates", { p_now: now }),
    ]);
    if (board.error) throw board.error;
    if (signals.error) throw signals.error;
    // The status must show even when this side count fails: its panel says so by itself.
    if (gates.error) console.error("Build gates error:", gates.error);
    const { orders, demo_store_slug: demoSlug } = signalsSchema.parse(signals.data);
    const answer: StatusAnswer = {
      board: boardSchema.parse(board.data),
      orders,
      gates: gates.error ? null : gatesSchema.parse(gates.data),
      demo_store: demoSlug === null ? null : `https://${storeAddress(demoSlug)}/`,
      now,
    };
    return NextResponse.json(answer);
  } catch (error) {
    console.error("System status API error:", error);
    return NextResponse.json({ error: "Failed to load the system status" }, { status: 500 });
  }
}
