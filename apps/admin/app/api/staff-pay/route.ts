import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { monthOf } from "@/lib/baghdad-day";
import { monthAsked } from "@/lib/staff-pay";
import { readStaffPayMonth } from "@/lib/staff-pay-read";

export const dynamic = "force-dynamic";

/**
 * GET /api/staff-pay?month=2026-12: each person's staff pay of one Baghdad
 * month and what was marked paid. Super admins only, as the pay on the Paying
 * page is. A failed read answers 500: a zero here would read as "nothing to pay".
 */
export async function GET(request: NextRequest) {
  const admin = await requireAdminPermission(request, "manage_commissions");
  if (admin instanceof NextResponse) return admin;

  const now = new Date();
  const asked = new URL(request.url).searchParams.get("month");
  const month = monthAsked(asked, now);
  if (asked !== null && month !== asked) {
    return NextResponse.json({ error: "Pick this month or one before it, from November 2026" }, { status: 400 });
  }
  try {
    return NextResponse.json(await readStaffPayMonth(createAdminClient(), month, monthOf(now)));
  } catch (error) {
    console.error("[staff-pay] read failed:", error);
    return NextResponse.json({ error: "Failed to read this month's staff pay" }, { status: 500 });
  }
}
