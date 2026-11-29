import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { logAdminActionOnce } from "@/lib/activity-logger";
import { notAnId } from "@/lib/route-id";
import { staffNameOf } from "@/lib/staff-names";
import { receiptShop } from "@/lib/topup-receipt-shop";
import { topupClaimSchema } from "@/lib/topup-queue";
import { staleTabWords } from "@/lib/saved-once";

const resultSchema = z.object({
  success: z.boolean(),
  error: z.string().optional(),
  repeat: z.boolean().optional(),
  claimed_name: z.string().nullable().optional(),
  claimed_at: z.string().nullable().optional(),
  previous_name: z.string().nullable().optional(),
});

/**
 * POST /api/wallet-topup-requests/:id/claim — "I'll check it" on a transfer
 * receipt (money desk q1), so two people do not check the same one.
 *   { take_over: false }  claims it; answered 409 with the colleague's name
 *                         when someone else is already checking it.
 *   { take_over: true }   takes it over from that colleague.
 * Pressing again while you hold it changes nothing. The claim and its staff
 * log row (claim_topup_request, take_over_topup_request) name the staff
 * member, once per press: a press again after a lost answer writes the row
 * only when the first press's row is not on record. A decided receipt is
 * answered 409.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminPermission(request, "check_payments");
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  const parsed = topupClaimSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: staleTabWords(parsed.error) ?? "Send { take_over: true } or { take_over: false }" },
      { status: 400 },
    );
  }

  try {
    const supabase = createAdminClient();
    const tenantId = await receiptShop(supabase, id);
    if (!tenantId) return NextResponse.json({ error: "Receipt not found" }, { status: 404 });

    const { data, error } = await supabase.rpc("admin_topup_claim", {
      _request_id: id,
      _admin_id: auth.user.id,
      _admin_name: await staffNameOf(supabase, auth),
      _take_over: parsed.data.take_over,
    });
    if (error) throw error;
    const result = resultSchema.parse(data);

    if (result.success) {
      // A repeat cannot tell a claim from a take-over, so either row counts as this press's.
      const tookOver = Boolean(result.previous_name);
      await logAdminActionOnce(
        auth,
        tookOver ? "take_over_topup_request" : "claim_topup_request",
        {
          requestId: parsed.data.request_id,
          repeat: result.repeat === true,
          idKey: "press_id",
          sameSend: [tookOver ? "claim_topup_request" : "take_over_topup_request"],
        },
        { tenantId, details: { request_id: id, ...(tookOver ? { previous_name: result.previous_name } : {}) } },
      );
      return NextResponse.json({
        ok: true,
        claimed_by: auth.user.id,
        claimed_name: result.claimed_name ?? null,
        claimed_at: result.claimed_at ?? null,
      });
    }
    if (result.error === "claimed") {
      const holder = result.claimed_name ?? "A colleague";
      return NextResponse.json(
        { error: `${holder} is checking this receipt.`, claimed_name: result.claimed_name ?? null, claimed_at: result.claimed_at ?? null },
        { status: 409 },
      );
    }
    if (result.error === "already_decided") {
      return NextResponse.json({ error: "This receipt was already decided." }, { status: 409 });
    }
    if (result.error === "not_found") return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
    return NextResponse.json({ error: result.error ?? "Could not claim the receipt" }, { status: 422 });
  } catch (error) {
    console.error("Receipt claim error:", error);
    return NextResponse.json({ error: "Failed to claim the receipt" }, { status: 500 });
  }
}
