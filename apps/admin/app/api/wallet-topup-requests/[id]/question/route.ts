import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { logAdminAction } from "@/lib/activity-logger";
import { notAnId } from "@/lib/route-id";
import { receiptQuestionSchema } from "@/lib/receipt-questions";
import { receiptShop } from "@/lib/topup-receipt-shop";

/**
 * POST /api/wallet-topup-requests/:id/question — staff opened WhatsApp to ask
 * the shop about its receipt (money desk q4): { topic }. The message goes from
 * the staff member's own WhatsApp, so the console only keeps that they asked
 * and what about, as a receipt_question row on the shop's timeline.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminPermission(request, "check_payments");
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  const parsed = receiptQuestionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Send { topic: wrong_amount | unclear_photo | not_found }" }, { status: 400 });
  }

  try {
    const supabase = createAdminClient();
    const tenantId = await receiptShop(supabase, id);
    if (!tenantId) return NextResponse.json({ error: "Receipt not found" }, { status: 404 });

    await logAdminAction(auth, "receipt_question", {
      tenantId,
      details: { request_id: id, topic: parsed.data.topic },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Receipt question log error:", error);
    return NextResponse.json({ error: "Failed to note the question" }, { status: 500 });
  }
}
