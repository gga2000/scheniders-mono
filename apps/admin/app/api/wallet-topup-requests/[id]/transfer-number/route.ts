import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { notAnId } from "@/lib/route-id";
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
 * number, so one transfer is not credited twice. Taking a receipt off a
 * number that was already credited needs a super admin (403). The database
 * writes the set_transfer_number row itself, with the old and the new number,
 * whenever the number changes; saving the same number again adds none.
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
    const { data, error } = await supabase.rpc("admin_topup_set_transfer_no", {
      _request_id: id,
      _admin_id: auth.user.id,
      _transfer_no: parsed.data.transfer_no,
    });
    if (error) throw error;
    const result = resultSchema.parse(data);

    if (result.success) {
      return NextResponse.json({ ok: true, transfer_no: result.transfer_no ?? null, repeats: result.repeats ?? [] });
    }
    if (result.error === "bad_number") {
      return NextResponse.json({ error: "A transfer number is 4 to 40 letters and digits" }, { status: 400 });
    }
    if (result.error === "repeat_needs_super_admin") {
      return NextResponse.json(
        { error: "This number is on a receipt that was already credited. Only a super admin can change it." },
        { status: 403 },
      );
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
