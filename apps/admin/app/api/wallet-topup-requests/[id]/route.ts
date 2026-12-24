import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { logAdminAction } from "@/lib/activity-logger";
import { hasPermission } from "@/lib/admin-permissions";
import { creditedRepeatSchema, topupDecisionSchema } from "@/lib/topup-queue";
import { notAnId } from "@/lib/route-id";

const resultSchema = z.object({
  success: z.boolean(),
  error: z.string().optional(),
  outcome: z.string().nullable().optional(),
  credited: z.number().nullable().optional(),
  receipt_no: z.number().nullable().optional(),
  /** An approval that went through over a receipt already credited (a super admin's reason). */
  overridden: z.boolean().optional(),
  /** The earlier credited receipts, when the database refused a repeat. */
  repeats: z.array(creditedRepeatSchema).optional(),
  can_override: z.boolean().optional(),
});

/** The database's refusals that are the caller's to fix, as HTTP answers. */
const REFUSALS: Record<string, { status: number; error: string }> = {
  not_found: { status: 404, error: "Request not found" },
  bad_amount: { status: 400, error: "The amount must be between 1,000 and 10,000,000 IQD" },
  over_asked: { status: 403, error: "More than the shop sent needs a super admin" },
  reason_required: { status: 400, error: "Say why the receipt is refused (3 to 300 characters)" },
  override_needs_super_admin: { status: 403, error: "Adding a receipt that was already credited needs a super admin" },
  override_reason_required: { status: 400, error: "Say why it is added again (3 to 300 characters)" },
};

/** The receipt's checks row, at most one: the number staff read off it, for the staff log. */
const checksSchema = z.object({ transfer_no: z.string().nullable() }).nullable();

/** The private bucket the shops' receipts are stored in. */
const RECEIPT_BUCKET = "wallet-receipts";

/**
 * The SHA-256 of the receipt file as stored, worked out here and not taken
 * from the shop's browser, which could send any figure it liked. Null when
 * the file cannot be read.
 */
async function storedFileSha256(supabase: ReturnType<typeof createAdminClient>, path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(RECEIPT_BUCKET).download(path);
  if (error || !data) return null;
  return createHash("sha256").update(Buffer.from(await data.arrayBuffer())).digest("hex");
}

/**
 * POST /api/wallet-topup-requests/:id — our team checked a transfer receipt
 * (Fermi B3).
 *   { approve: true, amount? }  adds `amount` (what really arrived; the shop's
 *                                own figure when left out) to the wallet. A
 *                                credit that covers the plan unlocks a locked
 *                                shop at once, and the payment gets a receipt
 *                                number. More than the shop's own figure is a
 *                                plain top-up, so only a login that may top
 *                                up wallets (super admins) can add it. A
 *                                receipt whose transfer number or file was
 *                                already credited on another receipt is
 *                                refused (422, code repeat_receipt, with the
 *                                earlier receipts) unless a super admin sends
 *                                `override_reason`. The file is read from
 *                                storage here and hashed, so a shop cannot
 *                                hide a repeat behind a made-up hash.
 *   { approve: false, reason }  refuses it; the shop is told the reason and
 *                                can send again.
 * The database does all of it in one transaction, with the request as the
 * payment's key, so a double click never adds the money twice. A request
 * already decided is answered 409.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminPermission(request, "check_payments");
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  const parsed = topupDecisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Send { approve: true, amount? } or { approve: false, reason }" },
      { status: 400 },
    );
  }
  const decision = parsed.data;

  try {
    const supabase = createAdminClient();
    // Read for the staff log before anything changes: a read that fails here
    // stops the request while nothing has moved, never after the money has.
    const { data: asked, error: askedError } = await supabase
      .from("wallet_topup_requests")
      .select("tenant_id, amount_iqd, method, receipt_path, checks:wallet_topup_checks(transfer_no)")
      .eq("id", id)
      .maybeSingle();
    if (askedError) throw askedError;

    // Approving checks the file itself against the receipts already credited.
    // A file that cannot be read stops the approval: nothing is checked, so
    // nothing is added. Refusing needs no file.
    let fileSha256: string | undefined;
    if (decision.approve && asked) {
      const hash = await storedFileSha256(supabase, asked.receipt_path);
      if (hash === null) {
        return NextResponse.json(
          { error: "The receipt file could not be read to check it. Try again in a moment." },
          { status: 502 },
        );
      }
      fileSha256 = hash;
    }

    const { data, error } = await supabase.rpc("decide_wallet_topup_request", {
      _request_id: id,
      _approve: decision.approve,
      _admin_id: auth.user.id,
      _amount: decision.approve ? decision.amount : undefined,
      _reason: decision.approve ? undefined : decision.reason,
      _may_add_more: hasPermission(auth.role, "top_up_wallet"),
      _file_sha256: fileSha256,
      _override_reason: decision.approve ? decision.override_reason : undefined,
    });
    if (error) throw error;
    const result = resultSchema.parse(data);
    if (result.success) {
      // The request row is the payment's own record (decided_by, decided_at).
      // This row puts the decision in the staff log too, with the shop and amount.
      await logAdminAction(auth, decision.approve ? "approve_topup_request" : "reject_topup_request", {
        tenantId: asked?.tenant_id ?? null,
        details: {
          request_id: id,
          amount_iqd: asked?.amount_iqd ?? null,
          method: asked?.method ?? null,
          outcome: result.outcome ?? null,
          ...(decision.approve
            ? {
                credited_iqd: result.credited ?? null,
                receipt_no: result.receipt_no ?? null,
                transfer_no: checksSchema.parse(asked?.checks ?? null)?.transfer_no ?? null,
                // Why a receipt already credited was credited again, in the staff log.
                ...(result.overridden ? { repeat_override_reason: decision.override_reason ?? null } : {}),
              }
            : { reason: decision.reason }),
        },
      });
      return NextResponse.json({
        ok: true,
        outcome: result.outcome ?? null,
        credited: result.credited ?? null,
        receipt_no: result.receipt_no ?? null,
      });
    }
    if (result.error === "already_decided") {
      return NextResponse.json({ error: "Request already decided", outcome: result.outcome ?? null }, { status: 409 });
    }
    if (result.error === "repeat_receipt") {
      return NextResponse.json(
        {
          error: "This receipt was already credited: the same transfer number or the same file is on an approved receipt.",
          code: "repeat_receipt",
          repeats: result.repeats ?? [],
          can_override: result.can_override ?? false,
        },
        { status: 422 },
      );
    }
    const refusal = result.error ? REFUSALS[result.error] : undefined;
    if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
    return NextResponse.json({ error: result.error ?? "Top-up failed" }, { status: 422 });
  } catch (error) {
    console.error("Wallet top-up decision error:", error);
    return NextResponse.json({ error: "Failed to decide the top-up request" }, { status: 500 });
  }
}
