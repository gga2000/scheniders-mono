/**
 * One member of staff's steps, read from the staff log (admin_activity_logs):
 * what the Team member page lists, charts and counts. The Team page's
 * "Actions" column counts the same rows (admin_team_counts).
 */

import { roleLabel } from "@/lib/admin-access";
import { formatCount, formatDayTime, formatIQD, formatMonth } from "@/lib/format";
import { changeTitle } from "@/lib/shop-timeline";
import { wordList } from "@/lib/word-list";
import { planLabel, statusLabel, type AdminRole } from "@/types/admin";
import { LEAD_STATUS_CONFIG, type StaffAction } from "@/types/leads";

/**
 * Rows under a person's id that are not their own step: a note that names
 * them (written under the colleague it names) and the end of a
 * look-as-the-merchant visit, already counted when it started.
 */
const NOT_OWN_STEPS = ["mention_in_note", "support_view_end"] as const;

/** For `.filter("action", "not.in", ...)`: the API writes a list as "(a,b)". */
export const NOT_OWN_STEPS_LIST = `(${NOT_OWN_STEPS.join(",")})`;

export const STAFF_LOG_COLUMNS = "id, action, tenant_id, details, created_at, tenant:tenants(business_name)";

export interface StaffLogRow {
  id: string;
  action: string;
  tenant_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
  tenant: { business_name: string | null } | { business_name: string | null }[] | null;
}

/** Steps the shop's own list has no words for, or leaves out. */
export const TEAM_WORDS: Record<string, string> = {
  add_note: "Wrote a note",
  convert_lead: "Turned a lead into a shop",
  build_store_for_lead: "Built a store for a lead",
  delete_lead: "Deleted a lead",
  reassign_lead: "Moved a lead to another owner",
  import_leads: "Imported leads",
  import_products: "Imported products",
  import_product_images: "Added imported product images",
  bulk_leads: "Changed several leads at once",
  export_data: "Downloaded a list",
  approve_topup_request: "Approved a receipt",
  reject_topup_request: "Refused a receipt",
  support_reply: "Answered a chat",
  update_settings: "Changed console settings",
  grant_admin_access: "Gave a colleague console access",
  remove_admin_access: "Took away a colleague's console access",
  alert_device_added: "Turned on phone alerts on a device",
  update_commission_config: "Changed the commission rules",
  staff_pay_marked_paid: "Marked staff pay as paid",
  staff_pay_paid_undone: "Undid a paid mark on staff pay",
  link_prime: "Linked a shop to Prime",
  save_merchant_view: "Saved a Merchants view",
  delete_merchant_view: "Deleted a Merchants view",
  reveal_customer_phone: "Showed a customer's full number",
  customer_same_person: "Joined two customers as one person",
  customer_same_person_undone: "Split two customers joined by hand",
  status_part_off: "Stopped watching a part on System status",
  plan_change_saved: "Changed plans and prices",
  plan_change_undone: "Undid a change to plans and prices",
  tool_try_on: "Let a shop try a tool",
  tool_try_end: "Ended a shop's tool try",
  shop_message_try: "Sent a group message to their own phone first",
  shop_message_sent: "Sent a message to a group of shops",
  paying_goal_set: "Set the paying shops goal",
  staff_task_given: "Gave a task",
  staff_task_done: "Finished a task",
  staff_task_reopened: "Opened a task again",
  staff_task_cancelled: "Took a task back",
  staff_repeat_added: "Added a task that repeats",
  staff_repeat_ended: "Stopped a task that repeats",
  setup_call_started: "Started a set-up call",
  setup_call_finished: "Finished a set-up call",
  money_day_closed: "Closed the day's money",
  receipt_reader_set: "Changed how receipts are read",
  receipt_added_by_itself: "A receipt was added automatically",
  receipt_second_look: "Looked again at a receipt added automatically",
  setup_delivery_prices: "Set a new shop's delivery prices",
  status_part_on: "Watched a part again on System status",
  status_test_alert: "Sent a test status alert",
  support_view_end: "Stopped looking as the merchant",
  shop_exit_reason: "Wrote why a shop left",
  signup_start_dismissed: "Took someone off the unfinished sign-ups",
  signup_start_messaged: "Messaged someone who left the sign-up",
  signup_start_restored: "Put someone back on the unfinished sign-ups",
  staff_text_change: "Changed a WhatsApp text",
  trial_reminder_switch: "Switched a trial reminder",
};

/** Marks on a person's staff pay of a month (Team > Commissions). */
const PAY_STEPS = new Set(["staff_pay_marked_paid", "staff_pay_paid_undone"]);

/** Steps on a lead, which the log names by the lead's shop name. */
const LEAD_STEPS = new Set(["delete_lead", "reassign_lead"]);

/** The lead form's fields, in the words the form uses (edit_lead rows name them). */
export const LEAD_FIELD_WORDS: Record<string, string> = {
  merchant_name: "name",
  industry_id: "industry",
  industry_detail: "industry detail",
  platform: "platform",
  platform_url: "page link",
  handle: "handle",
  follower_count: "followers",
  post_count: "posts",
  management_name: "manager's name",
  management_info: "manager details",
  page_phone: "page phone",
  phone_numbers: "phones",
  contact_via_dm: "contact by DM",
  website_url: "website",
  email: "email",
  avg_view_count: "views",
  avg_like_count: "likes",
  avg_comments_count: "comments",
  avg_order_count: "orders",
  address: "address",
  city: "city",
  governorate_code: "governorate",
  is_online_only: "online only",
  branches: "branches",
  priority: "priority",
  tags: "tags",
  source_campaign: "campaign",
  source_medium: "medium",
  is_draft: "draft",
};

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * A bulk bar press, from the count it really changed (rows since round 6 of
 * the staff console audit; older rows counted every ticked lead, so they keep
 * the general words).
 */
function bulkLeadsText(details: Record<string, unknown> | null): string | null {
  const changed = details?.changed;
  if (typeof changed !== "number") return null;
  const leads = changed === 1 ? "1 lead" : `${changed} leads`;
  if (details?.action === "change_status") {
    const status = Object.entries(LEAD_STATUS_CONFIG).find(([key]) => key === details.status)?.[1].label;
    return status ? `Marked ${leads} as ${status}` : null;
  }
  if (details?.action === "delete") {
    const names = Array.isArray(details.leads)
      ? details.leads.flatMap((lead: unknown) => {
          const name = typeof lead === "object" && lead !== null ? text((lead as { merchant_name?: unknown }).merchant_name) : null;
          return name ? [name] : [];
        })
      : [];
    return names.length > 0 ? `Deleted ${leads}: ${wordList(names, 3)}` : `Deleted ${leads}`;
  }
  return null;
}

/** "Edited a lead: Kawkab Baghdad, was Kawkab (name and phones)". */
function editLeadText(details: Record<string, unknown> | null): string {
  const name = text(details?.merchant_name);
  const was = text(details?.was);
  const fields = Array.isArray(details?.fields)
    ? details.fields.flatMap((field: unknown) => (typeof field === "string" ? [LEAD_FIELD_WORDS[field] ?? field.replace(/_/g, " ")] : []))
    : [];
  const lead = name ? `: ${name}${was && was !== name ? `, was ${was}` : ""}` : "";
  return `Edited a lead${lead}${fields.length > 0 ? ` (${wordList(fields, 4)})` : ""}`;
}

/** The industry Edit row's fields, in the row's words (edited industry rows name them). */
export const INDUSTRY_FIELD_WORDS: Record<string, string> = {
  name: "name",
  name_ar: "Arabic name",
  icon: "icon",
  color: "color",
  avg_order_value_iqd: "average order",
  is_active: "on or off",
};

/** A whole number in the log, or null. */
function count(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

/**
 * A change to the industry list, named: "Edited industry Beauty, was
 * Cosmetics (name and color)". Edit and move rows carry the name since round
 * 11 (migration 20261117141316); older ones say "an industry".
 */
function industryText(details: Record<string, unknown> | null): string | null {
  const name = text(details?.name);
  const industry = name ? `industry ${name}` : "an industry";
  switch (details?.change) {
    case "added":
      return `Added ${industry}`;
    case "removed":
      return `Removed ${industry}`;
    case "switched_off": {
      const leads = count(details.leads_using_it);
      return `Switched off ${industry}${leads ? ` (${leads === 1 ? "1 lead uses" : `${leads} leads use`} it)` : ""}`;
    }
    case "moved": {
      const from = count(details.from_place);
      const to = count(details.to_place);
      return `Moved ${industry}${from && to ? ` from place ${from} to ${to}` : ""}`;
    }
    case "edited": {
      const was = text(details.was);
      const fields = Array.isArray(details.fields)
        ? details.fields.flatMap((field: unknown) => (typeof field === "string" ? [INDUSTRY_FIELD_WORDS[field] ?? field.replace(/_/g, " ")] : []))
        : [];
      return `Edited ${industry}${name && was && was !== name ? `, was ${was}` : ""}${fields.length > 0 ? ` (${wordList(fields, 4)})` : ""}`;
    }
    default:
      return null;
  }
}

/**
 * "Deleted shop #100166 فخارة for good". The shop has no row left to name
 * it, so the log row keeps its number and name (admin_delete_shop).
 */
function deletedShopText(details: Record<string, unknown> | null): string {
  const number = typeof details?.shop_number === "number" ? ` #${details.shop_number}` : "";
  const name = text(details?.shop_name);
  return `Deleted shop${number}${name ? ` ${name}` : ""} for good`;
}

/** "Marked Noor's Nov 2026 pay as paid: 48,000 IQD", or null when the row lacks one of the three. */
function payText(action: string, details: Record<string, unknown> | null): string | null {
  const person = text(details?.person);
  const month = text(details?.month);
  const amount = count(details?.amount_iqd);
  if (!person || !month || amount === null) return null;
  const whose = `${person}'s ${formatMonth(month)} pay`;
  if (action === "staff_pay_marked_paid") return `Marked ${whose} as paid: ${formatIQD(amount)}`;
  return action === "staff_pay_paid_undone" ? `Took back the paid mark on ${whose}: ${formatIQD(amount)}` : null;
}

/** What the step did, in plain words: the shop's own list's words where it has them. */
export function staffActionText(action: string, details: Record<string, unknown> | null): string {
  if (action === "delete_shop") return deletedShopText(details);
  if (action === "bulk_leads") {
    const bulk = bulkLeadsText(details);
    if (bulk) return bulk;
  }
  if (action === "edit_lead") return editLeadText(details);
  if (PAY_STEPS.has(action)) return payText(action, details) ?? TEAM_WORDS[action];
  if (action === "update_settings" && details?.setting === "industries") {
    const industry = industryText(details);
    if (industry) return industry;
  }
  const words = TEAM_WORDS[action] ?? changeTitle(action, details) ?? action.replace(/_/g, " ");
  // The log keeps the lead's name: a deleted lead has no row left to name it.
  const lead = LEAD_STEPS.has(action) ? text(details?.merchant_name) : null;
  return lead ? `${words}: ${lead}` : words;
}

/**
 * The values the shop list's words for a step are made from (changeTitle in
 * lib/shop-timeline.ts): "Gave 7 free trial days" is not followed by "days: 7".
 */
const SAID_BY_CHANGE_TITLE: Record<string, readonly string[]> = {
  extend_trial: ["days"],
  extend_subscription: ["days"],
  convert_trial: ["days", "duration_days", "plan"],
  add_lock_orders: ["orders"],
  force_unlock: ["days"],
  status_change: ["status", "previous_status"],
  plan_change: ["plan"],
  change_plan: ["plan"],
  auto_renew_toggle: ["auto_renew"],
  pause_tenant: ["duration_days"],
  unpause_tenant: ["ended"],
  support_task_logged: ["outcome"],
  take_over_topup_request: ["previous_name"],
  set_transfer_number: ["transfer_no"],
  receipt_question: ["topic"],
  money_reminder: ["reason"],
};

/** What staffActionText already says about the row, by the keys it read. */
function saidByWords(action: string, details: Record<string, unknown> | null): readonly string[] {
  if (action === "bulk_leads") return bulkLeadsText(details) ? ["changed", "action", "status", "leads"] : [];
  if (action === "edit_lead") return ["merchant_name", "was", "fields"];
  if (action === "update_settings" && details?.setting === "industries" && industryText(details)) {
    return ["setting", "change", "name", "was", "fields", "leads_using_it", "from_place", "to_place"];
  }
  if (PAY_STEPS.has(action)) return payText(action, details) ? ["person", "month", "amount_iqd"] : [];
  if (LEAD_STEPS.has(action)) return ["merchant_name"];
  if (action === "delete_shop") return ["shop_number", "shop_name"];
  if (action in TEAM_WORDS) return [];
  return SAID_BY_CHANGE_TITLE[action] ?? [];
}

/** A key that holds an id: a uuid in the log says nothing to a reader. */
const ID_KEY = /(^|_)id$/;
/** An id under any other key: an owner move logs `from` and `to` as staff ids. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A time as the database writes it: "2026-11-17T03:21:24.887769+00:00". */
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/**
 * How a trial gift, a status change or a renewal was made (`source`): one shop at a time
 * is the usual way and says nothing; the Trials bulk bar does several.
 */
const SOURCE_WORDS: ReadonlyMap<string, string | null> = new Map([
  ["single", null],
  ["bulk", "Several shops at once"],
  // The shop paid its locked month on its lock screen, which turned renewal
  // back on (pay_billing_lock); the row's reason already says so.
  ["shop_paid", null],
  // The shop's own switch on its billing page (set_shop_renewal): the reason says it.
  ["shop_settings", null],
]);

/**
 * The log's keys in the console's words. An empty word means the value says it
 * alone ("25,000 IQD"). A key without one is printed as written, spaces for
 * its underscores.
 */
const KEY_WORDS: Readonly<Record<string, string>> = {
  amount: "",
  amount_iqd: "",
  credited_iqd: "Added",
  apps_iqd: "Qi and Zain Cash",
  ours_iqd: "Approved here",
  matches: "Matches our receipts",
  mode: "",
  ok: "The money arrived",
  refunded_iqd: "Refunded",
  previous_balance: "Balance before",
  previous_balance_iqd: "Balance before",
  new_balance: "Balance after",
  new_balance_iqd: "Balance after",
  prime_login: "Prime number",
  target_email: "Colleague",
  admin_role: "Role",
  merchant_name: "Lead",
  receipt_no: "Receipt",
  transfer_no: "Transfer number",
  call_back_at: "Call back",
  paused_until: "Paused until",
  current_period_end: "Month ends",
  previous_period_end: "Month ended before",
};
/** Whole dinars. */
const MONEY_KEYS = new Set(["amount", "amount_iqd", "credited_iqd", "apps_iqd", "ours_iqd", "refunded_iqd", "previous_balance", "previous_balance_iqd", "new_balance", "new_balance_iqd"]);
/** Numbers that name a thing: no thousands separator. */
const NUMBER_NAMES = new Set(["shop_number", "receipt_no", "transfer_no"]);
const PLAN_KEYS_OF_LOG = new Set(["plan", "previous_plan"]);
const PLAN_STEPS = new Set(["plan_change", "change_plan"]);
/** Values staff wrote as codes, by their key. */
const VALUE_WORDS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  setting: { payment_details: "payment details", seed_automation: "demo orders", industries: "industries" },
  outcome: { answered: "answered", no_answer: "no answer", later: "call later", approved: "approved", rejected: "refused" },
  method: { qi_card: "Qi Card", zain_cash: "Zain Cash" },
  mode: { off: "off", read: "read only", credit: "read and add" },
};

/** A plain value in words: money with its unit, a plan, a role or a status by its name, a time on the console's clock. */
function valueText(action: string, key: string, value: string | number | boolean): string {
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "number") {
    if (MONEY_KEYS.has(key)) return formatIQD(value);
    return NUMBER_NAMES.has(key) ? String(value) : formatCount(value);
  }
  if (TIMESTAMP.test(value) && !Number.isNaN(Date.parse(value))) return formatDayTime(value);
  if (PLAN_KEYS_OF_LOG.has(key) || (PLAN_STEPS.has(action) && (key === "from" || key === "to"))) return planLabel(value);
  if (key === "admin_role") return roleLabel(value);
  if (key === "status" || key === "previous_status") return statusLabel(value);
  return VALUE_WORDS[key]?.[value] ?? value;
}

/** "Balance before: 159,500 IQD", or the value alone where it needs no word. */
function detailText(action: string, key: string, value: string | number | boolean): string {
  const spaced = key.replace(/_/g, " ");
  const word = KEY_WORDS[key] ?? spaced.charAt(0).toUpperCase() + spaced.slice(1);
  const text = valueText(action, key, value);
  return word ? `${word}: ${text}` : text;
}

/**
 * Up to two of the row's plain values, "Rows: 40 · Kind: leads", for the
 * Activity log and Home's Recent Activity. Ids (session_id, industry_id, an
 * owner move's from and to), lists and empty values are left out, and so is
 * what the step's own words already say (a lead's name, the days given, the
 * old name); null when nothing is left. `shownBeside` names the keys the page
 * already shows next to it, as the Activity log's before and after does.
 */
export function staffLogSummary(action: string, details: Record<string, unknown> | null, shownBeside: readonly string[] = []): string | null {
  const said = new Set([...saidByWords(action, details), ...shownBeside]);
  const parts = Object.entries(details ?? {})
    .filter(([key]) => !said.has(key))
    .flatMap(([key, value]) =>
      !ID_KEY.test(key) && (typeof value === "string" || typeof value === "number" || typeof value === "boolean") ? [[key, value] as const] : [],
    )
    .filter(([, value]) => !(typeof value === "string" && (UUID.test(value) || value.trim() === "")))
    .flatMap(([key, value]) => {
      const source = key === "source" && typeof value === "string" ? SOURCE_WORDS.get(value) : undefined;
      if (source !== undefined) return source ? [source] : [];
      return [detailText(action, key, value)];
    })
    .slice(0, 2);
  return parts.length > 0 ? parts.join(" \u00b7 ") : null;
}

/** Task steps, whose title is between the two people the task names. */
const TASK_STEPS = new Set(["staff_task_given", "staff_task_done", "staff_task_reopened", "staff_task_cancelled"]);
/** Saved view steps: a view that is not shared is its maker's own. */
const VIEW_STEPS = new Set(["save_merchant_view", "delete_merchant_view"]);

/**
 * A log row's details as `viewer` may read them. Every admin reads the staff
 * log, but a task's title is for super admins and the people in the task, and
 * a private saved view's name for super admins and the person who made it.
 */
export function detailsFor(
  viewer: { id: string; role: AdminRole },
  row: { action: string; admin_user_id: string | null; details: Record<string, unknown> | null },
): Record<string, unknown> | null {
  const { details } = row;
  if (!details || viewer.role === "super_admin" || row.admin_user_id === viewer.id) return details;
  if (TASK_STEPS.has(row.action) && details.to !== viewer.id && details.from !== viewer.id) {
    return Object.fromEntries(Object.entries(details).filter(([key]) => key !== "title"));
  }
  if (VIEW_STEPS.has(row.action) && details.shared !== true && details.made_by !== viewer.id) {
    return Object.fromEntries(Object.entries(details).filter(([key]) => key !== "name"));
  }
  return details;
}

export function toStaffAction(row: StaffLogRow): StaffAction {
  const tenant = Array.isArray(row.tenant) ? row.tenant[0] ?? null : row.tenant;
  return {
    id: row.id,
    action: row.action,
    text: staffActionText(row.action, row.details),
    shop: row.tenant_id ? { id: row.tenant_id, name: tenant?.business_name ?? null } : null,
    created_at: row.created_at,
  };
}
