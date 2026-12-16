import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { exitReasonInputSchema } from "@/lib/trial-numbers";

/**
 * Why a shop left (idea 3): one reason from the short list, with a note.
 * Staff pick it after the call; picking again changes it. The database
 * writes the reason and the staff log line in one step
 * (admin_set_exit_reason) and takes who did it from admin_users.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdminPermission(request, "handle_support");
  if (auth instanceof NextResponse) return auth;

  const parsed = exitReasonInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }

  const { tenant_id, reason, note } = parsed.data;
  const { data, error } = await createAdminClient().rpc("admin_set_exit_reason", {
    _tenant_id: tenant_id,
    _reason: reason,
    _note: note,
    _admin_user_id: auth.user.id,
  });
  if (error) {
    console.error("Exit reason save failed:", error);
    return NextResponse.json({ error: "Failed to save the reason" }, { status: 500 });
  }
  const answer = data as { success?: boolean; error?: string } | null;
  if (!answer?.success) {
    const missing = answer?.error === "not_found";
    return NextResponse.json(
      { error: missing ? "That shop is not found." : "Write what the other reason was." },
      { status: missing ? 404 : 400 },
    );
  }
  return NextResponse.json({ success: true, reason });
}
