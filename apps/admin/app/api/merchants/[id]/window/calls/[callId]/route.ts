import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { notAnId } from "@/lib/route-id";
import { CallEditSchema, CallSavedSchema, stepRefusal } from "@/lib/shop-window-steps";

export const dynamic = "force-dynamic";

/**
 * PATCH {outcome, note, call_back_at}: change your own call within 10
 * minutes, while it is still the shop's latest. admin_shop_window_edit_call
 * checks who, when and which, moves or drops the promised call, and logs the
 * change.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string; callId: string }> }) {
  const admin = await requireAdminPermission(request, "handle_support");
  if (admin instanceof NextResponse) return admin;
  const { id, callId } = await params;
  const missing = notAnId(id, callId);
  if (missing) return missing;

  const parsed = CallEditSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }

  const { data, error } = await createAdminClient().rpc("admin_shop_window_edit_call", {
    p_call_id: callId,
    p_admin_id: admin.user.id,
    p_outcome: parsed.data.outcome,
    p_note: parsed.data.note,
    p_call_back_at: parsed.data.outcome === "later" ? parsed.data.call_back_at : null,
  });
  const refusal = stepRefusal(error);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
  if (error) {
    console.error("[window/calls] edit failed:", id, callId, error.message);
    return NextResponse.json({ error: "Could not change the call. Try again." }, { status: 500 });
  }
  return NextResponse.json({ success: true, call: CallSavedSchema.parse(data) });
}
