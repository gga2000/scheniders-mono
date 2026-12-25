"use server";

import { z } from "zod";
import { resolveCaller } from "@/lib/auth/resolve-order-caller";
import { reportOrderError } from "@/lib/order-telemetry";
import { createSupabaseServiceClient } from "@/lib/supabase-server";

const refundInputSchema = z.object({
    sessionId: z.uuid(),
    requestId: z.uuid(),
    orderId: z.uuid(),
    lines: z.array(z.object({ index: z.int().min(0), quantity: z.int().min(1) })).min(1).max(200),
    condition: z.enum(["sealed", "opened_usable", "damaged"]),
    reason: z.string().trim().max(200).nullable(),
    /** A manager's OK from till_approve, when the shop's rule asks for one. */
    approvalId: z.uuid().nullable(),
});
export type TillRefundInput = z.infer<typeof refundInputSchema>;

export type TillRefundError = "locked" | "not_allowed" | "needs_manager" | "sale_not_found" | "too_many" | "failed";
export type TillRefundResult =
    | { success: true; orderNumber: string; amount: number }
    /** With needs_manager, `amount` is what the manager's OK must cover, as the server priced it. */
    | { success: false; error: TillRefundError; amount?: number };

const refundedSchema = z.object({ order_id: z.string(), amount: z.number() });

/** The refusals of till_refund, by the words it raises them with. */
const REFUSALS: ReadonlyArray<readonly [string, TillRefundError]> = [
    ["till_locked", "locked"],
    ["refund_not_allowed", "not_allowed"],
    ["needs_manager", "needs_manager"],
    ["sale_not_found", "sale_not_found"],
    ["left to take back", "too_many"],
];

/**
 * Cash back for a till sale. Refund orders are made by the server only, so the
 * till asks here; till_refund checks that the session is this caller's, that
 * the cashier may refund, the manager's OK, and prices the pieces itself.
 */
export async function refundTillSaleAction(input: TillRefundInput, accessToken: string): Promise<TillRefundResult> {
    // Not "not_allowed": that tells a cashier they may not refund, and this is a sign-in that ran out.
    const resolved = await resolveCaller(accessToken);
    if ("error" in resolved) return { success: false, error: "failed" };

    const parsed = refundInputSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: "failed" };
    const req = parsed.data;

    const { data, error } = await createSupabaseServiceClient().rpc("till_refund", {
        p_opened_by: resolved.caller.userId,
        p_session_id: req.sessionId,
        p_request_id: req.requestId,
        p_order_id: req.orderId,
        p_lines: req.lines.map((l) => ({ original_line: l.index, qty: l.quantity })),
        p_condition: req.condition,
        p_reason: req.reason,
        p_approval_id: req.approvalId,
    });
    if (error) {
        const refusal = REFUSALS.find(([words]) => error.message.includes(words));
        if (refusal?.[1] === "needs_manager") {
            const amount = Number(error.details);
            return Number.isSafeInteger(amount) && amount > 0
                ? { success: false, error: "needs_manager", amount }
                : { success: false, error: "needs_manager" };
        }
        if (refusal) return { success: false, error: refusal[1] };
        reportOrderError(error, { operation: "tillRefund", tenantId: resolved.caller.tenantId });
        return { success: false, error: "failed" };
    }
    const saved = refundedSchema.parse(data);
    return { success: true, orderNumber: saved.order_id, amount: saved.amount };
}
