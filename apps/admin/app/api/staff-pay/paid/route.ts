import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { monthOf } from "@/lib/baghdad-day";
import { formatIQD } from "@/lib/format";
import { markPaidAnswerSchema, markPaidSchema, monthAsked, type StaffPayMonth } from "@/lib/staff-pay";
import { readStaffPayMonth } from "@/lib/staff-pay-read";

export const dynamic = "force-dynamic";

/**
 * POST {person_id, month, amount_iqd}: marks a person's staff pay of a month as
 * paid. It is a record: no money moves. The amount is worked out again here,
 * and one that differs from what the screen showed writes nothing. Super admins
 * only; admin_staff_pay_mark checks that again, writes one record per person
 * and month whoever presses twice, and adds the staff log line.
 */
export async function POST(request: NextRequest) {
  const admin = await requireAdminPermission(request, "manage_commissions");
  if (admin instanceof NextResponse) return admin;

  const parsed = markPaidSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Say who, which month and the amount" }, { status: 400 });
  }
  const { person_id, month, amount_iqd } = parsed.data;
  const now = new Date();
  if (monthAsked(month, now) !== month) {
    return NextResponse.json({ error: "Only this month or one before it can be marked as paid." }, { status: 400 });
  }

  const supabase = createAdminClient();
  let pay: StaffPayMonth;
  try {
    pay = await readStaffPayMonth(supabase, month, monthOf(now));
  } catch (error) {
    console.error("[staff-pay/paid] read before the mark failed:", error);
    return NextResponse.json({ error: "The pay could not be worked out. Nothing was marked: try again." }, { status: 500 });
  }
  const person = pay.people.find((p) => p.id === person_id);
  if (!person) {
    return NextResponse.json({ error: "This person was not on the team that month." }, { status: 409 });
  }
  // One already marked goes on: the database gives back that first mark.
  if (!person.payment && person.amount_iqd !== amount_iqd) {
    return NextResponse.json(
      { error: `The amount changed to ${formatIQD(person.amount_iqd)} since you opened this. Nothing was marked: check it and press again.` },
      { status: 409 },
    );
  }

  const { data, error } = await supabase.rpc("admin_staff_pay_mark", {
    _by: admin.user.id,
    _person: person_id,
    _month: `${month}-01`,
    _amount: amount_iqd,
    _payers: pay.payers,
  });
  if (error?.code === "42501") return NextResponse.json({ error: "You are not allowed to do this." }, { status: 403 });
  const answer = error ? null : markPaidAnswerSchema.safeParse(data);
  if (!answer?.success) {
    console.error("[staff-pay/paid] mark failed:", error?.message ?? answer?.error.issues[0]);
    // The mark may be written when only the answer was unreadable, so this never says it was not.
    return NextResponse.json({ error: "The answer could not be read. Look at the person's line, then press again: it is recorded once." }, { status: 500 });
  }
  return NextResponse.json(answer.data);
}
