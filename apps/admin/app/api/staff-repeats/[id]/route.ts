import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { notAnId } from "@/lib/route-id";
import { taskRefusal } from "@/lib/staff-tasks";

export const dynamic = "force-dynamic";

/** DELETE: stop a task that repeats. Tasks it already gave stay. Super admins only. */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminPermission(request, "give_staff_tasks");
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  const { error } = await createAdminClient().rpc("admin_staff_repeat_end", { _admin: admin.user.id, _repeat: id });
  const refusal = taskRefusal(error);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
  if (error) {
    console.error("[staff-repeats] stop failed:", id, error.message);
    return NextResponse.json({ error: "The task was not stopped. Try again." }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
