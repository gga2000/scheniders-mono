import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { moneyDaySchema, moneyInDayAnswerSchema, type MoneyInDay } from "@/lib/money-in-day";
import { readStaffProfiles, staffNames } from "@/lib/staff-names";
import { AUTOMATIC } from "@/lib/shop-timeline";

/**
 * GET /api/money-desk/today?day=YYYY-MM-DD — the money desk's Today tab (r1):
 * money in for one Baghdad day (today when no day is given) by how it came
 * and by staff person, receipts refused, credit above receipts, free days
 * given and receipts waiting now. Read by staff who check payments.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminPermission(request, "check_payments");
  if (auth instanceof NextResponse) return auth;

  const typed = new URL(request.url).searchParams.get("day");
  const day = typed === null || typed === "" ? null : moneyDaySchema.safeParse(typed);
  if (day && !day.success) {
    return NextResponse.json({ error: day.error.issues[0]?.message ?? "Not a day" }, { status: 400 });
  }

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc("admin_money_in_day", day ? { _day: day.data } : {});
    if (error) throw error;
    const answer = moneyInDayAnswerSchema.parse(data);
    const names = staffNames(await readStaffProfiles(supabase, answer.by_staff.map((row) => row.admin_user_id)));
    const result: MoneyInDay = {
      ...answer,
      by_staff: answer.by_staff.map((row) => ({ ...row, name: names.get(row.admin_user_id) ?? AUTOMATIC })),
    };
    return NextResponse.json(result);
  } catch (error) {
    console.error("Money in day API error:", error);
    return NextResponse.json({ error: "Failed to load the day's money" }, { status: 500 });
  }
}
