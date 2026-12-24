import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { addRepeatSchema, staffRepeatsSchema } from "@/lib/staff-repeats";
import { taskRefusal } from "@/lib/staff-tasks";

export const dynamic = "force-dynamic";

/** GET: the tasks that repeat, daily first. Super admins only. */
export async function GET(request: NextRequest) {
  const admin = await requireAdminPermission(request, "give_staff_tasks");
  if (admin instanceof NextResponse) return admin;

  const { data, error } = await createAdminClient().rpc("admin_staff_repeats");
  const parsed = error ? null : staffRepeatsSchema.safeParse(data);
  if (!parsed?.success) {
    console.error("[staff-repeats] read failed:", error?.message ?? parsed?.error.issues[0]);
    return NextResponse.json({ error: "Failed to read the tasks that repeat" }, { status: 500 });
  }
  return NextResponse.json({ repeats: parsed.data });
}

/**
 * POST {to, title, note?, every, weekday?, monthday?, at}: a task that lands
 * on the person's list every day, week or month. Super admins only;
 * admin_staff_repeat_add checks the giver again and writes the staff log.
 */
export async function POST(request: NextRequest) {
  const admin = await requireAdminPermission(request, "give_staff_tasks");
  if (admin instanceof NextResponse) return admin;

  const parsed = addRepeatSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  const { to, title, note, every, weekday, monthday, at } = parsed.data;
  const { data, error } = await createAdminClient().rpc("admin_staff_repeat_add", {
    _by: admin.user.id,
    _to: to,
    _title: title,
    _note: note ?? null,
    _every: every,
    _weekday: every === "week" ? (weekday ?? null) : null,
    _monthday: every === "month" ? (monthday ?? null) : null,
    _at: at,
  });
  const refusal = taskRefusal(error);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
  if (error) {
    console.error("[staff-repeats] add failed:", error.message);
    return NextResponse.json({ error: "The task was not saved. Try again." }, { status: 500 });
  }
  return NextResponse.json({ success: true, repeat: data });
}
