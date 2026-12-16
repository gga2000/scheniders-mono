import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { giveTaskSchema, taskRefusal } from "@/lib/staff-tasks";

export const dynamic = "force-dynamic";

/**
 * POST {to, title, note?, tenant_id?, due_at?}: give a staff member a task
 * (My work round 2). Super admins only. admin_staff_task_add checks the giver
 * again, saves the task, writes the staff log line and sends the person a
 * phone alert when they have a device.
 */
export async function POST(request: NextRequest) {
  const admin = await requireAdminPermission(request, "give_staff_tasks");
  if (admin instanceof NextResponse) return admin;

  const parsed = giveTaskSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }

  const { data, error } = await createAdminClient().rpc("admin_staff_task_add", {
    _by: admin.user.id,
    _to: parsed.data.to,
    _title: parsed.data.title,
    _note: parsed.data.note ?? null,
    _tenant: parsed.data.tenant_id ?? null,
    _due: parsed.data.due_at ?? null,
  });
  const refusal = taskRefusal(error);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
  if (error) {
    console.error("[staff-tasks] give failed:", error.message);
    return NextResponse.json({ error: "The task was not saved. Try again." }, { status: 500 });
  }
  return NextResponse.json({ success: true, task: data });
}
