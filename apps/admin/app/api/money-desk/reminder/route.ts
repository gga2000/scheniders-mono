import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { logAdminActionOnce } from "@/lib/activity-logger";
import { moneyReminderSchema } from "@/lib/needs-money";

/**
 * POST /api/money-desk/reminder — staff opened WhatsApp with a payment
 * reminder for a shop on Needs money (n2): { tenant_id, reason, request_id }.
 * The message goes from the staff member's own WhatsApp, so the console keeps
 * only that they sent it and why, as a money_reminder row on the shop's
 * timeline; Needs money shows the last one. One row per press: the same
 * request id again (a retry after a lost answer) writes it only when the
 * first press's row is not on record.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdminPermission(request, "check_payments");
  if (auth instanceof NextResponse) return auth;

  const parsed = moneyReminderSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid body" }, { status: 400 });
  }

  try {
    const { data: shop, error } = await createAdminClient()
      .from("tenants")
      .select("id")
      .eq("id", parsed.data.tenant_id)
      .maybeSingle();
    if (error) throw error;
    if (!shop) return NextResponse.json({ error: "Shop not found" }, { status: 404 });

    await logAdminActionOnce(
      auth,
      "money_reminder",
      { requestId: parsed.data.request_id, repeat: true },
      { tenantId: shop.id, details: { reason: parsed.data.reason } },
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Money reminder log error:", error);
    return NextResponse.json({ error: "Failed to note the reminder" }, { status: 500 });
  }
}
