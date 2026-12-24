// =====================================================================
// Is this store taking orders right now?
// =====================================================================
// One rule for every server path that creates or grows an order — the
// checkout and the post-purchase upsell — so a store an admin has paused
// cannot keep accepting order lines through a side door.
// =====================================================================

export interface TenantOrderGateRow {
  status: string;
  /** A demo store built for a sales lead: nobody owns it yet to see orders. */
  is_prospect: boolean;
  restrictions: {
    paused_until?: string | null;
    reason?: string | null;
    blocks?: { new_orders?: boolean };
  } | null;
}

/** An admin paused this live store with new orders blocked: the
 *  shopper-facing Arabic message, or null. An expired pause window is treated
 *  as inactive. */
export function orderPauseMessage(tenant: TenantOrderGateRow, nowMs: number = Date.now()): string | null {
  if (tenant.status !== "limited" || tenant.is_prospect) return null;
  const restrictions = tenant.restrictions ?? null;
  const pausedUntil = restrictions?.paused_until ? Date.parse(restrictions.paused_until) : null;
  // Lift the pause ONLY for a valid timestamp that is in the past. A missing
  // OR unparseable (NaN) end date fails CLOSED — the store stays paused —
  // rather than letting a malformed `paused_until` silently accept orders.
  const stillPaused = pausedUntil === null || Number.isNaN(pausedUntil) || pausedUntil > nowMs;
  if (!stillPaused || !restrictions?.blocks?.new_orders) return null;
  return restrictions.reason || "المتجر موقّف الطلبات هسه.";
}

/** Why the store is not taking orders (a shopper-facing Arabic message), or
 *  null when it is. */
export function tenantOrderBlock(tenant: TenantOrderGateRow, nowMs: number = Date.now()): string | null {
  if (
    tenant.status !== "active" &&
    tenant.status !== "trial" &&
    tenant.status !== "limited"
  ) {
    return "المتجر مو شغّال هسه.";
  }
  if (tenant.is_prospect) return "هذا متجر تجريبي وما يستقبل طلبات.";
  return orderPauseMessage(tenant, nowMs);
}

/** The hint create_storefront_order raises when an unpaid store has used its
 *  lock allowance (20261116014641_billing_lock_instead_of_suspend.sql). */
export const BILLING_PAUSED_HINT = "BILLING_PAUSED";

/** The shopper's line when the store has paused new orders for billing: kind,
 *  with the store's WhatsApp so the sale is not lost. Never says why. */
export function billingPausedMessage(whatsappNumber: string | null | undefined): string {
  const wa = whatsappNumber?.trim();
  return wa
    ? `المتجر ما يستقبل طلبات جديدة هسه. راسل المتجر على واتساب ${wa} حتى يكمل طلبك.`
    : "المتجر ما يستقبل طلبات جديدة هسه. جرّب مرة ثانية بعدين.";
}
