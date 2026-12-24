import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { notAnId } from "@/lib/route-id";

export const dynamic = "force-dynamic";

/**
 * DELETE: takes back a "paid" mark pressed by mistake. The record stays as
 * history and the month goes back to waiting (admin_staff_pay_undo, which
 * checks the super admin again and writes the staff log). Undoing twice is
 * one undo.
 */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminPermission(request, "manage_commissions");
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  const { error } = await createAdminClient().rpc("admin_staff_pay_undo", { _by: admin.user.id, _payment: id });
  if (error?.code === "42501") return NextResponse.json({ error: "You are not allowed to do this." }, { status: 403 });
  if (error?.message === "staff_pay_mark_not_found") {
    return NextResponse.json({ error: "This payment is not on record any more." }, { status: 404 });
  }
  if (error) {
    console.error("[staff-pay/paid] undo failed:", id, error.message);
    return NextResponse.json({ error: "The mark was not undone. Try again." }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
