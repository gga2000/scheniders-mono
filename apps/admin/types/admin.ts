import { PLAN_KEYS, planName } from "@scheniders/shared/plans";
import type { ListBillingLock } from "@/lib/billing-lock-label";

export type AdminRole = "super_admin" | "support_staff";

/**
 * A plan's name in the console, from the product's own plan names
 * (packages/shared/src/plans.ts: Start, Team, Business, Custom), so staff and
 * the merchant name a plan alike. "internal" keeps the console's longer word.
 * A shop can be on any plan the product sells, not only those staff move
 * shops to: a bare PLAN_LABELS[plan] broke Pipeline for a Team shop (round 18).
 */
export function planLabel(plan: string): string {
  return plan === "internal" ? "Internal (no billing)" : planName(plan, "en");
}

/** Every plan a shop can be on, for the plan filters. */
export const PLAN_FILTER_OPTIONS: ReadonlyArray<{ value: string; label: string }> = PLAN_KEYS.map((value) => ({
  value,
  label: planLabel(value),
}));

/**
 * The plans staff move a shop to: the three with a price, plus "internal" for
 * our own shops (never billed). Custom is left out: it is set by agreement.
 */
export const PLAN_TIERS = ["starter", "growth", "professional", "internal"] as const;
export type PlanTier = (typeof PLAN_TIERS)[number];
export const PLAN_LABELS: Readonly<Record<PlanTier, string>> = {
  starter: planLabel("starter"),
  growth: planLabel("growth"),
  professional: planLabel("professional"),
  internal: planLabel("internal"),
};
/** The database's tenant_status enum, every value a shop's status can hold. */
export const TENANT_STATUSES = ["trial", "active", "limited", "suspended", "cancelled"] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];
/**
 * A shop's status in the Merchants page's words, as its card chip says it.
 * The Table, Sheet and Compare views printed the stored key ("limited")
 * once #1476 took away the capitals that had hidden it (round 17).
 */
export const STATUS_LABELS: Readonly<Record<TenantStatus, string>> = {
  trial: "Trial",
  active: "Active",
  limited: "Paused",
  suspended: "On hold",
  cancelled: "Cancelled",
};

/** The same words for a status read as a plain string (the support card's shop row). */
export function statusLabel(status: string): string {
  const known = TENANT_STATUSES.find((s) => s === status);
  return known ? STATUS_LABELS[known] : status;
}

/**
 * Whether a shop's trial was paid, read from its newest subscription
 * (lib/shop-status-choice `trialPayment`): no subscription, a trial never
 * paid, or a subscription that was paid.
 */
export type TrialPayment = "no_subscription" | "never_paid" | "paid";

export interface TenantRestrictions {
  paused_until?: string | null;
  paused_at?: string | null;
  paused_by?: string | null;
  reason?: string | null;
  /** The status the pause replaced, kept by the database so lifting the pause can give it back. */
  status_before?: string | null;
  blocks?: {
    new_orders?: boolean;
    new_products?: boolean;
    team_invites?: boolean;
    storefront_writes?: boolean;
  };
}

export type TableDensity = "compact" | "comfortable" | "spacious";
export type ViewMode = "cards" | "table" | "sheet" | "map" | "kanban" | "subscriptions";

export interface SortConfig {
  column: string;
  direction: "asc" | "desc";
}

export interface SavedView {
  id: string;
  name: string;
  icon?: string;
  filters: {
    planFilter: string | null;
    statusFilter: string | null;
    cityFilter: string | null;
    balanceFilter: string | null;
    healthFilter: string | null;
    searchQuery?: string;
    dateRange?: { from: string | null; to: string | null };
    advancedFilters?: AdvancedFilters | null;
  };
  sort?: SortConfig[];
  columns?: string[];
  isDefault?: boolean;
}

export interface FilterCondition {
  field: string;
  operator: "equals" | "not_equals" | "gt" | "gte" | "lt" | "lte" | "between" | "in" | "not_in" | "contains" | "not_contains" | "before" | "after" | "within_last";
  /** A list for "in", one typed or picked value for the others. */
  value: string | string[];
  /** The far end of "between". */
  secondValue?: string;
}

export interface FilterGroup {
  logic: "and" | "or";
  conditions: FilterCondition[];
}

export interface AdvancedFilters {
  logic: "and" | "or";
  groups: FilterGroup[];
}

export interface AdminUser {
  id: string;
  email: string;
  role: AdminRole;
  full_name: string | null;
  avatar_url: string | null;
}

/** What each part adds to, or takes from, 50 in a shop's health score. */
export interface HealthParts {
  status: number;
  wallet: number;
  orders: number;
}

export interface AdminTenant {
  id: string;
  display_id?: number | null;
  business_name: string;
  slug: string;
  /** The stored plan key: any plan the product sells, not only PLAN_TIERS. Name it with planLabel. */
  plan: string;
  status: TenantStatus;
  trial_ends_at: string | null;
  branding: {
    logo_url: string | null;
    primary_color: string;
    secondary_color: string;
  };
  settings: {
    timezone: string;
    language: string;
    currency: string;
  };
  contact_email: string | null;
  contact_phone: string | null;
  address: string | null;
  city: string | null;
  created_at: string;
  // Prospect fields
  is_prospect?: boolean;
  prospect_lead_id?: string | null;
  // Computed fields
  tags: string[];
  last_active_at: string | null;
  /** Our fees from this shop (monthly fee, delivered orders, paid messages), last 30 Baghdad days. */
  fees_30d: number;
  /** The same fees, today on the Baghdad calendar. */
  fees_today: number;
  orders_30d?: number;
  /** People who can sign in to the shop today. Sent by the Merchants list. */
  team_members?: number;
  order_sparkline: number[];
  /** 0 to 100, worked out by the database: the number the health filter uses. */
  staff_health_score: number;
  /** What that score is made of. */
  staff_health_parts: HealthParts;
  /** Set when the billing lock holds the shop; its status still reads "trial" or "active". */
  billing_lock?: ListBillingLock | null;
  /** The newest subscription is trialing, active or past due. Sent by the Merchants list. */
  subscription_running?: boolean;
  /** Whether its trial was paid: Trial can be picked unless it was, and Active saves as Trial for a trial never paid. Sent by the Merchants list. */
  trial_payment?: TrialPayment;
  pinned_note?: {
    content: string;
    updated_at: string;
    admin_label: string | null;
  } | null;
  restrictions?: TenantRestrictions | null;
  // Joined data
  wallet?: {
    balance_iqd: number;
    threshold_iqd: number;
    total_charged_iqd: number;
    total_topped_up_iqd: number;
  };
  usage?: {
    orders_count: number;
    orders_charged: number;
    team_members_count: number;
  };
}

export type AdminAction =
  | "top_up_wallet"
  | "adjust_balance"
  | "change_plan"
  | "extend_trial"
  | "suspend_tenant"
  | "reactivate_tenant"
  | "add_note"
  | "bulk_action"
  | "export_data"
  | "update_settings"
  | "manage_subscription"
  | "manage_tags"
  | "manage_commissions"
  | "convert_lead"
  | "delete_leads"
  | "link_prime"
  | "override_prime_link"
  | "handle_support"
  | "pause_whatsapp"
  | "check_payments"
  | "manage_demo_store"
  | "manage_admins"
  | "review_trials"
  | "import_products"
  | "review_whatsapp_templates"
  | "delete_shops"
  | "delete_any_saved_view"
  | "open_anyones_work"
  | "see_full_phones"
  | "edit_staff_texts"
  | "manage_trial_reminders"
  | "take_back_money"
  | "change_owner_login"
  | "view_all_stores"
  | "give_staff_tasks"
  | "set_up_shops";

// Merchant table column definitions
export type MerchantColumnId =
  | "business" | "plan" | "status" | "city" | "balance" | "orders"
  | "health" | "revenue" | "lastActive" | "tags" | "sparkline" | "actions";

export interface MerchantColumn {
  id: MerchantColumnId;
  label: string;
  locked?: boolean;
}

export const MERCHANT_COLUMNS: MerchantColumn[] = [
  { id: "business", label: "Business", locked: true },
  { id: "plan", label: "Plan" },
  { id: "status", label: "Status" },
  { id: "city", label: "City" },
  { id: "balance", label: "Balance" },
  { id: "orders", label: "Orders, 30 days" },
  { id: "health", label: "Health" },
  { id: "revenue", label: "Our fees, 30 days" },
  { id: "lastActive", label: "Last active" },
  { id: "tags", label: "Tags" },
  { id: "sparkline", label: "Trend" },
  { id: "actions", label: "Actions" },
];
