import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest } from "@/lib/api-auth";
import { lastDaysStart, monthOf } from "@/lib/baghdad-day";
import { monthsEnding } from "@/lib/console-stats";
import { everyRow } from "@/lib/every-row";
import { CUSTOMER_SHOP } from "@/lib/customer-shops";
import { effectiveStatus } from "@/lib/effective-status";
import { RISK_LISTED_FROM, riskReasons, riskScore, type ShopAtRisk } from "@/lib/shops-at-risk";
import { CALL_OUTCOMES } from "@/lib/support";

interface TenantRow {
  id: string;
  display_id: number | null;
  /** The owner's phone, in full for every active admin, as Subscriptions and Trials show it. */
  contact_phone: string | null;
  business_name: string;
  plan: string;
  status: string;
  /** The pause, if any: a paused trial is still a trial (lib/effective-status). */
  restrictions: unknown;
  city: string | null;
  created_at: string;
  /** The health score's parts; `orders` is 0 only for a shop with no real order in 30 days. */
  staff_health_parts: { orders: number };
}

/** Billing-locked shops (admin_locked_shops), shop id to reason: their status still reads "trial" or "active". */
const lockedShopsSchema = z.record(z.string(), z.enum(["trial_ended", "unpaid"]));

interface WalletRow {
  tenant_id: string;
  balance_iqd: number;
  threshold_iqd: number;
}

/** A call staff logged (support_calls), whichever screen it was logged from. */
const callRowSchema = z.object({
  tenant_id: z.string(),
  admin_name: z.string(),
  outcome: z.enum(CALL_OUTCOMES),
  created_at: z.string(),
});

export async function GET(request: NextRequest) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const supabase = createAdminClient();

    const now = new Date();
    const twentyFourHoursAgo = new Date(
      now.getTime() - 24 * 60 * 60 * 1000
    ).toISOString();

    // Every list is read to its last row and a failed read throws: a short or
    // empty list here would say "no shops at risk" when the truth is unknown.
    const [tenants, wallets, ordersResult, locksResult, callRows] = await Promise.all([
      everyRow<TenantRow>((from, to) =>
        supabase
          .from("tenants")
          .select("id, display_id, contact_phone, business_name, plan, status, restrictions, city, created_at, staff_health_parts")
          // The demo store and prospect stores (lib/customer-shops) are never shops at risk.
          .match(CUSTOMER_SHOP)
          .order("id")
          .range(from, to)
      ),
      everyRow<WalletRow>((from, to) =>
        supabase
          .from("wallet")
          .select("tenant_id, balance_iqd, threshold_iqd")
          .order("tenant_id")
          .range(from, to)
      ),
      // Real orders only: admin_order_facts leaves out the demo store, whose
      // invented orders would keep this tile busy when every real shop is quiet,
      // and the deleted, draft, test and practice rows.
      supabase
        .from("admin_order_facts")
        .select("id", { count: "exact", head: true })
        .gte("created_at", twentyFourHoursAgo),
      // The same lock rule as the Merchants list and the shop page.
      supabase.rpc("admin_locked_shops"),
      // Every call logged today, on the Baghdad day, newest first: one read
      // for the whole list. A failed one fails the page: "nobody called" when
      // the truth is unknown gets a shop called twice.
      everyRow<unknown>((from, to) =>
        supabase
          .from("support_calls")
          .select("tenant_id, admin_name, outcome, created_at")
          .gte("created_at", lastDaysStart(1, now))
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to)
      ),
    ]);

    if (ordersResult.error) throw ordersResult.error;
    if (locksResult.error) throw locksResult.error;
    const locked = lockedShopsSchema.parse(locksResult.data);
    const ordersLast24h = ordersResult.count ?? 0;

    // Build lookup maps
    const tenantMap = new Map(tenants.map((t) => [t.id, t]));
    const calledToday = new Map<string, ShopAtRisk["called_today"]>();
    for (const call of z.array(callRowSchema).parse(callRows)) {
      if (!calledToday.has(call.tenant_id)) {
        calledToday.set(call.tenant_id, { by: call.admin_name, at: call.created_at, outcome: call.outcome });
      }
    }
    const walletMap = new Map(wallets.map((w) => [w.tenant_id, w]));

    // ---------------------------------------------------------------------------
    // Platform Health
    // ---------------------------------------------------------------------------

    const totalTenants = tenants.length;
    const activeTenants = tenants.filter((t) => t.status === "active").length;
    // A paused trial too, as Trials and the Merchants Trial pill count it.
    const trialTenants = tenants.filter((t) => effectiveStatus(t.status, t.restrictions) === "trial").length;
    const suspendedTenants = tenants.filter(
      (t) => t.status === "suspended"
    ).length;

    // ---------------------------------------------------------------------------
    // Risk Scoring
    // ---------------------------------------------------------------------------

    const riskIndicators: ShopAtRisk[] = [];

    for (const tenant of tenants) {
      // A cancelled shop has already left: it is no longer at risk of leaving.
      if (tenant.status === "cancelled") continue;
      const wallet = walletMap.get(tenant.id);
      // No orders: no real order in the 30 Baghdad days that end today, the
      // orders the health score counts, never the plan's usage counter, which
      // misses store checkout orders and keeps removed ones.
      const reasons = riskReasons({
        status: tenant.status,
        wallet,
        orders: tenant.staff_health_parts.orders,
        lock: locked[tenant.id],
      });
      const score = riskScore(reasons);
      if (score < RISK_LISTED_FROM) continue;
      riskIndicators.push({
        tenant_id: tenant.id,
        display_id: tenant.display_id,
        business_name: tenant.business_name,
        plan: tenant.plan,
        risk_score: score,
        reasons,
        balance_iqd: wallet?.balance_iqd ?? 0,
        threshold_iqd: wallet?.threshold_iqd ?? 0,
        owner_phone: tenant.contact_phone?.trim() || null,
        called_today: calledToday.get(tenant.id) ?? null,
      });
    }

    // Sort by risk score descending
    riskIndicators.sort((a, b) => b.risk_score - a.risk_score);

    // ---------------------------------------------------------------------------
    // Low Balance Wallets
    // ---------------------------------------------------------------------------

    // Only the wallets of shops still with us: the wallet list holds every
    // shop's, the demo store, prospect stores and cancelled shops too.
    const lowBalanceWallets = wallets
      .flatMap((w) => {
        const shop = tenantMap.get(w.tenant_id);
        return shop && shop.status !== "cancelled" && w.balance_iqd < w.threshold_iqd ? [{ w, shop }] : [];
      })
      .map(({ w, shop }) => ({
        tenant_id: w.tenant_id,
        business_name: shop.business_name,
        balance_iqd: w.balance_iqd,
        threshold_iqd: w.threshold_iqd,
      }))
      .sort((a, b) => a.balance_iqd - b.balance_iqd);

    // ---------------------------------------------------------------------------
    // Tenant Growth
    // ---------------------------------------------------------------------------

    // Months are Baghdad months: a shop that signs up at 01:00 on the 1st in
    // Baghdad belongs to the new month, though it is still the old one in UTC.
    const [lastMonthKey, thisMonthKey] = monthsEnding(monthOf(now), 2);
    const thisMonth = tenants.filter((t) => monthOf(t.created_at) === thisMonthKey).length;
    const lastMonth = tenants.filter((t) => monthOf(t.created_at) === lastMonthKey).length;

    return NextResponse.json({
      platformHealth: {
        totalTenants,
        activeTenants,
        trialTenants,
        suspendedTenants,
        ordersLast24h,
      },
      riskIndicators,
      lowBalanceWallets,
      tenantGrowth: {
        thisMonth,
        lastMonth,
      },
    });
  } catch (error) {
    console.error("Health API error:", error);
    return NextResponse.json(
      { error: "Failed to fetch health data" },
      { status: 500 }
    );
  }
}
