import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { secondLookRefusal, secondLookSchema } from "@/lib/receipt-reads";
import { notAnId } from "@/lib/route-id";

/**
 * POST {ok: true} or {ok: false, reason}: the second look at a receipt that
 * was added by itself. Not fine takes the money back out of the wallet and
 * tells the shop why (admin_receipt_second_look, which writes the staff log).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminPermission(request, "check_payments");
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  const parsed = secondLookSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  const { error } = await createAdminClient().rpc("admin_receipt_second_look", {
    p_request_id: id,
    p_admin_id: auth.user.id,
    p_ok: parsed.data.ok,
    p_reason: parsed.data.ok ? null : parsed.data.reason,
  });
  const refusal = secondLookRefusal(error);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
  if (error) {
    console.error("[receipt-reads] second look failed:", id, error.message);
    return NextResponse.json({ error: "Not saved. Look at the shop's wallet before trying again." }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
