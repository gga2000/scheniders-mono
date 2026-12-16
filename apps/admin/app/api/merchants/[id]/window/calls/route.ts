import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { notAnId } from "@/lib/route-id";
import { adminDisplayName } from "@/lib/support-admin-name";
import { SUPPORT_SEND_UNSURE } from "@/lib/support";
import { CallBodySchema, CallSavedSchema, stepRefusal } from "@/lib/shop-window-steps";

export const dynamic = "force-dynamic";

/**
 * POST {outcome, note, call_back_at, request_id}: log a call from the shop
 * window (package 3, idea 9). "Call later" needs a time; it becomes a
 * promised call in the caller's "My calls due" and in Support's Today list.
 * admin_shop_window_log_call writes the call, the promise and the staff log
 * line in one transaction, once per request id.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminPermission(request, "handle_support");
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  const parsed = CallBodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc("admin_shop_window_log_call", {
      p_tenant_id: id,
      p_admin_id: admin.user.id,
      p_admin_name: await adminDisplayName(supabase, admin),
      p_outcome: parsed.data.outcome,
      p_note: parsed.data.note,
      p_call_back_at: parsed.data.call_back_at,
      p_request_id: parsed.data.request_id,
    });
    const refusal = stepRefusal(error);
    if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
    if (error) throw error;
    return NextResponse.json({ success: true, call: CallSavedSchema.parse(data) });
  } catch (error) {
    console.error("[window/calls] log failed:", id, error instanceof Error ? error.message : error);
    // The call may be saved and its answer lost; the same request id makes a retry safe.
    return NextResponse.json({ error: SUPPORT_SEND_UNSURE }, { status: 502 });
  }
}
