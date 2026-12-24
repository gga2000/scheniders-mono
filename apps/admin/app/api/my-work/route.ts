import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest } from "@/lib/api-auth";
import { hasPermission } from "@/lib/admin-permissions";
import { myWorkSchema } from "@/lib/my-work";


export const dynamic = "force-dynamic";

/**
 * GET /api/my-work[?person=<staff id>] — one staff member's work today
 * (admin_my_work): calls due, chats waiting, shops in trouble, receipts,
 * steps done, the team's counts, and the tasks a super admin gave the
 * person (admin_staff_tasks, My work round 2), and whose alerts are on. Everyone reads their own page; only a
 * super admin may name another person (build plan, package 4: "Ali sees a
 * person switch to look at anyone's page"). The person is the signed-in
 * login unless a super admin names someone, never a value the browser can
 * set for itself.
 */
export async function GET(request: NextRequest) {
  const admin = await requireAdminFromRequest(request);
  if (admin instanceof NextResponse) return admin;

  const asked = new URL(request.url).searchParams.get("person");
  let person = admin.user.id;
  if (asked && asked !== admin.user.id) {
    if (!hasPermission(admin.role, "open_anyones_work")) {
      return NextResponse.json({ error: "Only a super admin can open someone else's work." }, { status: 403 });
    }
    if (!z.uuid().safeParse(asked).success) {
      return NextResponse.json({ error: "Not a staff member" }, { status: 404 });
    }
    person = asked;
  }

  const supabase = createAdminClient();
  const [{ data, error }, tasksRead, devices] = await Promise.all([
    supabase.rpc("admin_my_work", { _admin: person }),
    supabase.rpc("admin_staff_tasks", { _person: person }),
    supabase.from("admin_push_subscriptions").select("admin_user_id"),
  ]);
  if (error || tasksRead.error || devices.error) {
    console.error("My work API error:", error ?? tasksRead.error ?? devices.error);
    return NextResponse.json({ error: "Failed to load the work list" }, { status: 500 });
  }
  const parsed = myWorkSchema.safeParse({ ...(data as object), tasks: tasksRead.data, alerts_on: [...new Set(devices.data.map((d) => d.admin_user_id))] });
  if (!parsed.success) {
    console.error("My work API: unexpected answer", parsed.error.issues.slice(0, 3));
    return NextResponse.json({ error: "Failed to load the work list" }, { status: 500 });
  }
  if (!parsed.data.person) {
    return NextResponse.json({ error: "Not a staff member" }, { status: 404 });
  }
  return NextResponse.json(parsed.data);
}
