import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest } from "@/lib/api-auth";
import { givenAwaySchema, givenAwayView } from "@/lib/given-away";

export const dynamic = "force-dynamic";

/**
 * GET /api/revenue/given-away — what Revenue shows beside the fees (r2, r3):
 * free days given each month and their worth, credit above a receipt's
 * figure, and what shops below zero still owe. Open to the same admins as
 * /api/revenue, and read apart from it, so the fee numbers still load where
 * admin_given_away_months is not there yet.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;

  try {
    const { data, error } = await createAdminClient().rpc("admin_given_away_months");
    if (error) throw error;
    return NextResponse.json(givenAwayView(givenAwaySchema.parse(data)));
  } catch (error) {
    console.error("Given away API error:", error);
    return NextResponse.json({ error: "Failed to load what was given away" }, { status: 500 });
  }
}
