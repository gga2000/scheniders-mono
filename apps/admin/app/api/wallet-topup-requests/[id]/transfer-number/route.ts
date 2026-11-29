import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { logAdminActionOnce } from "@/lib/activity-logger";
import { notAnId } from "@/lib/route-id";
import { receiptShop } from "@/lib/topup-receipt-shop";
import { staleTabWords } from "@/lib/saved-once";
import { transferNoSchema, transferRepeatSchema } from "@/lib/topup-queue";

const resultSchema = z.object({
  success: z.boolean(),
  error: z.string().optional(),
  transfer_no: z.string().nullable().optional(),
  repeats: z.array(transferRepeatSchema).optional(),
});

/**
 * POST /api/wallet-topup-requests/:id/transfer-number — the transfer number
 * staff read off a receipt (money desk q5): { transfer_no }, empty to clear
 * it. The database cleans it (Arabic digits, spaces, dashes, hidden marks)
 * and answers with every other receipt, from any shop, that carries the same
 * number, so one transfer is not credited twice. Logged as
 * set_transfer_number, once per press: a save again after a lost answer
 * writes the row only when the first save's row is not on record.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminPermission(request, "check_payments");
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  const parsed = transferNoSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: staleTabWords(parsed.error) ?? "Send { transfer_no } as text" }, { status: 400 });
  }

  try {
    const supabase = createAdminClient();
    const tenantId = await receiptShop(supabase, id);
    if (!tenantId) return NextResponse.json({ error: "Receipt not found" }, { status: 404 });

    const { data, error } = await supabase.rpc("admin_topup_set_transfer_no", {
      _request_id: id,
      _admin_id: auth.user.id,
      _transfer_no: parsed.data.transfer_no,
    });
    if (error) throw error;
    const result = resultSchema.parse(data);

    if (result.success) {
      const transferNo = result.transfer_no ?? null;
      const repeats = result.repeats ?? [];
      await logAdminActionOnce(
        auth,
        "set_transfer_number",
        { requestId: parsed.data.request_id, repeat: true, idKey: "press_id" },
        {
          tenantId,
          details: {
            request_id: id,
            transfer_no: transferNo,
            same_number_receipts: repeats.length,
            other_shop_receipts: repeats.filter((other) => !other.same_shop).length,
          },
        },
      );
      return NextResponse.json({ ok: true, transfer_no: transferNo, repeats });
    }
    if (result.error === "bad_number") {
      return NextResponse.json({ error: "A transfer number is 4 to 40 letters and digits" }, { status: 400 });
    }
    if (result.error === "already_decided") {
      return NextResponse.json({ error: "This receipt was already decided." }, { status: 409 });
    }
    if (result.error === "not_found") return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
    return NextResponse.json({ error: result.error ?? "Could not save the transfer number" }, { status: 422 });
  } catch (error) {
    console.error("Receipt transfer number error:", error);
    return NextResponse.json({ error: "Failed to save the transfer number" }, { status: 500 });
  }
}
