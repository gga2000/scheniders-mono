import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { hasPermission } from "@/lib/admin-permissions";
import { logAdminAction } from "@/lib/activity-logger";
import { notAnId } from "@/lib/route-id";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const bodySchema = z
  .object({
    shopId: z.number().int().positive().optional(),
    /**
     * Why staff link to an account another shop holds (F-01), or without the
     * shop's code proof, where the database asks for 10 characters or more
     * (reason_too_short): it alone knows whether the shop proved the account.
     */
    reason: z.string().trim().min(3).max(500).optional(),
  })
  .nullable();
const answerSchema = z.object({
  success: z.boolean(),
  error: z.string().optional(),
  shared: z.boolean().optional(),
  proven: z.boolean().optional(),
  /** Wrong tries locked this shop out of the account's codes (its own ten in a day, or thirty by all shops; or the request says so), and how many there are on the account now. */
  code_locked: z.boolean().optional(),
  wrong_tries: z.number().int().nonnegative().optional(),
});

/** Why an approval could not link, as the bell shows it. */
const REFUSALS: Record<string, { status: number; error: string }> = {
  not_found: { status: 404, error: "Request not found" },
  already_linked: { status: 409, error: "Already linked" },
  not_resolved: { status: 409, error: "Prime has not linked this account to our system yet. Ask Prime first." },
  no_shop: { status: 409, error: "Pick the Prime shop first." },
  unknown_shop: { status: 400, error: "That shop is not on this Prime account." },
  not_existing: { status: 409, error: "This request is for a new Prime account." },
  shared_account: {
    status: 403,
    error: "Another shop already holds this Prime account. Only a super admin can link a second shop to it, with a reason.",
  },
  needs_code: {
    status: 403,
    error: "The shop can still prove this account with the WhatsApp code we send. Only a super admin can link it without the code, with a reason.",
  },
  code_locked: {
    status: 403,
    error:
      "Wrong codes were typed for this Prime account too many times. Only a super admin can link it, after phoning the number on the Prime account, with a reason.",
  },
  super_admin_required: {
    status: 403,
    error:
      "The shop has not proved this Prime account with a WhatsApp code. Only a super admin can link it, after phoning the number on the Prime account, with a reason.",
  },
  reason_required: {
    status: 400,
    error: "Write why: the shop did not prove this account with a WhatsApp code, or another shop holds it.",
  },
  reason_too_short: {
    status: 400,
    error: "Write at least 10 characters: who answered on the Prime account's number, and what they confirmed.",
  },
  reason_too_long: { status: 400, error: "Keep the reason under 500 characters." },
};

/**
 * POST /api/prime-link-requests/:id — approve a shop's Prime link (Fermi A3),
 * or a shop's request for a new Prime account (see the branch below).
 * Makes the link with the Prime account the merchant app found for it;
 * `shopId` picks the Prime shop when the account has several.
 *
 * approve_prime_link_request decides, under one lock on the account (F-01):
 * an account another shop already holds links only for a super admin, and
 * only with a written `reason`. An account the shop did not prove with its
 * WhatsApp code (D-01) links only for a super admin, whatever the outcome
 * (a code can still reach the owner, its codes are locked by wrong tries, or
 * no code can reach it: needs_review, which is every request while the
 * WhatsApp code switch is off), and only with a `reason` of 10 characters
 * or more: who answered on the Prime account's number. The super admin
 * right is `override_prime_link` here AND an active super admin row for the
 * approver in admin_users, read by the database itself. Support staff link
 * only an account the shop proved and nobody else holds.
 * The link, the closed request, the reason and the shop's notice are one
 * transaction; the staff log keeps the reason.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminPermission(request, "link_prime");
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid request id" }, { status: 400 });
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

  try {
    const supabase = createAdminClient();
    // Read the shop for the staff log before anything changes.
    const { data: asked, error: askedError } = await supabase
      .from("prime_link_requests")
      .select("tenant_id, kind, outcome")
      .eq("id", id)
      .maybeSingle();
    if (askedError) throw askedError;

    // A new Prime account: approving lets the merchant app's prime-sync cron
    // create it at Prime and link the shop (within minutes). A refused account
    // (create_failed) is approved again once sorted with Prime.
    if (asked?.kind === "new") {
      if (asked.outcome !== "awaiting_approval" && asked.outcome !== "create_failed") {
        return NextResponse.json({ error: "This request is not waiting for approval." }, { status: 409 });
      }
      const { data: approved, error: approveError } = await supabase
        .from("prime_link_requests")
        .update({ approved_at: new Date().toISOString(), approved_by: auth.user.id, outcome: null, checked_at: null })
        .eq("id", id)
        .eq("kind", "new")
        .is("linked_at", null)
        .in("outcome", ["awaiting_approval", "create_failed"])
        .select("id");
      if (approveError) throw approveError;
      if (!approved?.length) return NextResponse.json({ error: "This request changed. Refresh and look again." }, { status: 409 });
      await logAdminAction(auth, "link_prime", { tenantId: asked.tenant_id, details: { request_id: id, new_account: true } });
      return NextResponse.json({ ok: true });
    }

    const reason = body.data?.reason ?? null;
    const { data, error } = await supabase.rpc("approve_prime_link_request", {
      _request_id: id,
      _shop_id: body.data?.shopId ?? null,
      _approved_by: auth.user.id,
      _may_override: hasPermission(auth.role, "override_prime_link"),
      _reason: reason,
    });
    if (error) throw error;
    const answer = answerSchema.parse(data);
    if (answer.success) {
      await logAdminAction(auth, "link_prime", {
        tenantId: asked?.tenant_id ?? null,
        details: {
          request_id: id,
          picked_shop_id: body.data?.shopId ?? null,
          shared: answer.shared ?? false,
          proven: answer.proven ?? false,
          code_locked: answer.code_locked ?? false,
          wrong_tries: answer.wrong_tries ?? 0,
          reason,
        },
      });
      return NextResponse.json({ ok: true });
    }
    const refusal = REFUSALS[answer.error ?? ""] ?? { status: 409, error: "Could not link" };
    return NextResponse.json({ error: refusal.error }, { status: refusal.status });
  } catch (error) {
    console.error("Prime link approve error:", error);
    return NextResponse.json({ error: "Failed to link the shop" }, { status: 500 });
  }
}
