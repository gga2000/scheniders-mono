import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest } from "@/lib/api-auth";
import { checkBilling } from "@/lib/billing-check";
import { checkMoney } from "@/lib/money-check";

/**
 * GET /api/billing-check: shops the daily renewal job missed
 * (lib/billing-check.ts) and what the money check found (lib/money-check.ts),
 * for the staff bell. Empty lists mean billing is running and adds up.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;

  try {
    const supabase = createAdminClient();
    const [missed, moneyIssues] = await Promise.all([checkBilling(supabase, Date.now()), checkMoney(supabase)]);
    return NextResponse.json({ ...missed, moneyIssues });
  } catch (error) {
    console.error("Billing check API error:", error);
    return NextResponse.json({ error: "Failed to check billing" }, { status: 500 });
  }
}
