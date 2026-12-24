import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { readDayRange } from "@/lib/baghdad-day";
import { readMyCallsDue } from "@/lib/my-calls-due";
import { fetchMerchantListStats } from "@/lib/console-stats";
import { ATTENTION, computedShopFilters } from "@/lib/merchant-filters";
import { merchantSearchFilter } from "@/lib/merchant-search";
import { ON_TRIAL_FILTER } from "@/lib/effective-status";
import { DEFAULT_MERCHANT_SORT, readMerchantSort } from "@/lib/merchant-sort";
import { readShopCity } from "@/lib/shop-city";
import { SHOP_COLUMNS, SHOP_IDENTITY_PATHS, SHOP_WALLET_COLUMNS, withShopIdentity } from "@/lib/shop-columns";
import { readAdvancedFilters } from "@/lib/advanced-filters";
import { CUSTOMER_SHOP } from "@/lib/customer-shops";
import { shopHealth } from "@/lib/shop-health-score";
import { isSubscriptionRunning } from "@/lib/shop-actions";
import { trialPayment, type PickSubscription } from "@/lib/shop-status-choice";

/**
 * A shop's staff tags: staff_shop_tags is keyed by the shop, so the database
 * sends one object, or null for a shop never tagged.
 */
const staffTagsSchema = z.object({ tags: z.array(z.string()) }).nullish();

/** The "ids" query value, when it is given: shop ids. */
const shopIdsSchema = z.array(z.string().uuid()).min(1).max(50).optional();

/**
 * One page of the Merchants list, read with the service role: the API route
 * (/api/merchants) answers with it, and the Merchants page reads its first
 * page on the server. Callers check the staff sign-in first. A query value
 * that cannot be read is answered with `badRequest`.
 *
 * `callsDue=1` keeps only the shops of `caller.staffId` with a support call
 * due today or late (lib/my-calls-due): the caller passes the signed-in
 * person's id, so the browser never names whose shops.
 */
export async function readMerchantsList(searchParams: URLSearchParams, caller: { staffId?: string } = {}) {

  const plan = searchParams.get("plan");
  const status = searchParams.get("status");
  // The city picker names a governorate; a shop's city is however the merchant typed it.
  const city = readShopCity(searchParams.get("city"));
  if ("error" in city) return { badRequest: city.error };
  const search = searchParams.get("search");
  const balance = searchParams.get("balance");
  const health = searchParams.get("health");
  // Sign-up days, on the Baghdad calendar.
  const days = readDayRange(searchParams);
  if ("error" in days) return { badRequest: days.error };
  const advanced = readAdvancedFilters(searchParams.get("advanced"));
  if ("error" in advanced) return { badRequest: advanced.error };
  const sort = readMerchantSort(searchParams.get("sort") || DEFAULT_MERCHANT_SORT);
  if ("error" in sort) return { badRequest: sort.error };
  const page = Math.max(1, Number(searchParams.get("page") ?? "1"));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") ?? "50")));
  const includeSparkline = searchParams.get("include_sparkline") === "true";
  // "ids=a,b": only these shops, for a screen that shows named shops with the list's numbers.
  const ids = shopIdsSchema.safeParse(searchParams.get("ids")?.split(",") ?? undefined);
  if (!ids.success) {
    return { badRequest: "ids must be shop ids, at most 50" };
  }

  const callsDue = searchParams.get("callsDue");
  if (callsDue !== null && callsDue !== "1") return { badRequest: "callsDue must be 1" };
  if (callsDue && !caller.staffId) return { badRequest: "callsDue needs a signed-in staff member" };

  const offset = (page - 1) * limit;

  const supabase = createAdminClient();

  const callsDueShops = callsDue && caller.staffId ? await readMyCallsDue(supabase, caller.staffId) : null;
  // No call due: no shop to list, and an empty id list is not a filter PostgREST takes.
  if (callsDueShops?.length === 0) return { merchants: [], total: 0, page, limit };

  // ── Main query ─────────────────────────────────────────────────────
  let query = supabase
    .from("tenants")
    // The health parts are the database's; the score is their sum (lib/shop-health-score),
    // so the parts are worked out once per row. Staff tags live in staff_shop_tags,
    // which merchants cannot read.
    .select(`${SHOP_COLUMNS}, ${SHOP_IDENTITY_PATHS}, wallet(${SHOP_WALLET_COLUMNS}), staff_shop_tags(tags), staff_health_parts`, {
      count: "exact",
    })
    // The demo store and prospect stores (lib/customer-shops) have their own way in, not a row among customers.
    .match(CUSTOMER_SHOP);

  if (ids.data) query = query.in("id", ids.data);
  // Both narrow the list when both are given: PostgREST joins its filters with AND.
  if (callsDueShops) query = query.in("id", callsDueShops);
  if (plan) query = query.eq("plan", plan);
  // "attention" is not a value of the status column: it is one of the computed filters below.
  // "trial" lists a paused trial too, as Trials does (lib/effective-status).
  if (status === "trial") query = query.or(ON_TRIAL_FILTER);
  else if (status && status !== ATTENTION) query = query.eq("status", status);
  // "بغداد", "Baghdad" and "baghdad " are one city: the same pattern the map reads.
  if (city.governorate) query = query.filter("city", "imatch", city.governorate.pattern);
  // Needs attention, the balance band and the health band are worked out in
  // the database, over every shop, before the list is cut into pages.
  for (const [column, operator, value] of computedShopFilters({ status, balance, health })) {
    query = query.filter(column, operator, value);
  }

  if (search) query = query.or(merchantSearchFilter(search));
  if (advanced.or) query = query.or(advanced.or);

  if (days.gte) query = query.gte("created_at", days.gte);
  if (days.lt) query = query.lt("created_at", days.lt);

  // ── Multi-column sort ──────────────────────────────────────────────
  // Empty values (a shop with no wallet or no city) go last either way.
  for (const { column, ascending } of sort) {
    query = query.order(column, { ascending, nullsFirst: false });
  }

  // Shops made in the same instant need a fixed order, or a page boundary can skip or repeat one.
  query = query.order("id", { ascending: true });

  query = query.range(offset, offset + limit - 1);

  const { data: tenants, error, count } = await query;

  if (error) throw error;

  if (!tenants || tenants.length === 0) {
    return {
      merchants: [],
      total: count ?? 0,
      page,
      limit,
    };
  }

  // ── Numbers per merchant ───────────────────────────────────────────
  // Counted in the database (admin_merchant_list_stats): real orders and our
  // fees over the last 30 Baghdad days, the last order and wallet line, the
  // newest usage row and the billing lock. A failed read fails the request;
  // it never draws a busy shop as a quiet one.
  const tenantIds = tenants.map((t) => t.id);

  const [stats, pinned, subscriptions] = await Promise.all([
    fetchMerchantListStats(supabase, tenantIds),
    // Most recent pinned note per tenant wins.
    supabase
      .from("admin_notes")
      .select("tenant_id, content, updated_at, admin_label")
      .in("tenant_id", tenantIds)
      .eq("is_pinned", true)
      .order("updated_at", { ascending: false }),
    // The newest subscription per shop, as the billing lock reads it: whether
    // a paying shop has a month that free days can lengthen.
    supabase
      .from("subscriptions")
      .select("tenant_id, status, current_period_end, created_at")
      .in("tenant_id", tenantIds)
      .order("created_at", { ascending: false }),
  ]);
  if (pinned.error) throw pinned.error;
  if (subscriptions.error) throw subscriptions.error;

  const newestSubscription = new Map<string, PickSubscription>();
  for (const row of subscriptions.data ?? []) {
    if (!newestSubscription.has(row.tenant_id)) newestSubscription.set(row.tenant_id, row);
  }

  const pinnedNoteMap = new Map<string, { content: string; updated_at: string; admin_label: string | null }>();
  for (const note of pinned.data ?? []) {
    if (!pinnedNoteMap.has(note.tenant_id)) {
      pinnedNoteMap.set(note.tenant_id, {
        content: note.content,
        updated_at: note.updated_at,
        admin_label: note.admin_label ?? null,
      });
    }
  }

  // ── Assemble enriched merchants ────────────────────────────────────
  const merchants = tenants.map(({ staff_shop_tags: staffTags, staff_health_parts: healthParts, ...tenant }) => {
    const row = stats.get(tenant.id);
    if (!row) throw new Error(`No list numbers for shop ${tenant.id}`);

    return {
      // The name and logo the shop's storefront shows (lib/shop-columns).
      ...withShopIdentity(tenant),
      ...shopHealth(healthParts),
      // One row per shop, so the API gives an object, or null for a shop never tagged.
      tags: staffTagsSchema.parse(staffTags)?.tags ?? [],
      // The later of the last wallet line and the last real order.
      last_active_at: laterOf(row.last_wallet_at, row.last_order_at),
      // Our fees (monthly fee, delivered orders, messages), not every wallet charge.
      fees_30d: row.fees_30d,
      fees_today: row.fees_today,
      orders_30d: row.orders_30d,
      // Active members today. The usage row's team number below is written once, at sign-up.
      team_members: row.team_members,
      order_sparkline: includeSparkline ? row.order_sparkline : [],
      usage:
        row.usage_orders_count === null
          ? null
          : {
              orders_count: row.usage_orders_count,
              orders_charged: row.usage_orders_charged ?? 0,
              team_members_count: row.usage_team_members_count ?? 0,
            },
      // A locked shop still has status "trial" or "active"; this is what tells them apart.
      billing_lock: row.lock_reason ? { reason: row.lock_reason, since: row.lock_since } : null,
      subscription_running: isSubscriptionRunning(newestSubscription.get(tenant.id)?.status),
      // Which status moves admin_update_shop accepts, and what it saves for Active.
      trial_payment: trialPayment(newestSubscription.get(tenant.id), tenant.trial_ends_at),
      pinned_note: pinnedNoteMap.get(tenant.id) ?? null,
    };
  });

  return {
    merchants,
    total: count ?? 0,
    page,
    limit,
  };
}

/** The later of two instants; either may be missing. */
function laterOf(a: string | null, b: string | null): string | null {
  if (!a || !b) return a ?? b;
  return new Date(a).getTime() >= new Date(b).getTime() ? a : b;
}
