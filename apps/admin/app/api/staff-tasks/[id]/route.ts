import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest, requireAdminPermission } from "@/lib/api-auth";
import { notAnId } from "@/lib/route-id";
import { taskRefusal, tickTaskSchema } from "@/lib/staff-tasks";

export const dynamic = "force-dynamic";

/**
 * PATCH {done}: tick a task off, or back on. Any staff member may ask; the
 * database lets only the person it is for, or whoever gave it.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminFromRequest(request);
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  const parsed = tickTaskSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const { data, error } = await createAdminClient().rpc("admin_staff_task_done", {
    _admin: admin.user.id,
    _task: id,
    _done: parsed.data.done,
  });
  const refusal = taskRefusal(error);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
  if (error) {
    console.error("[staff-tasks] tick failed:", id, error.message);
    return NextResponse.json({ error: "The tick was not saved. Try again." }, { status: 500 });
  }
  return NextResponse.json({ success: true, task: data });
}

/** DELETE: take a task back. Super admins only, and only the one who gave it. */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminPermission(request, "give_staff_tasks");
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  const { data, error } = await createAdminClient().rpc("admin_staff_task_cancel", { _admin: admin.user.id, _task: id });
  const refusal = taskRefusal(error);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
  if (error) {
    console.error("[staff-tasks] take back failed:", id, error.message);
    return NextResponse.json({ error: "The task was not taken back. Try again." }, { status: 500 });
  }
  return NextResponse.json({ success: true, task: data });
}
