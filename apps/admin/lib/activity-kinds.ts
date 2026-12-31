/**
 * The kinds of step the staff log (admin_activity_logs) holds, by the action
 * names the console and its SQL functions write. The Activity page filters by
 * kind and the bell picks an icon by kind. The words for one step stay in
 * lib/staff-actions.ts.
 *
 * The old filter offered names nothing writes (login, create, update,
 * delete, suspend_tenant, impersonate, top_up_wallet), so a filtered page
 * said "No activity logged yet" over a log full of steps.
 */
export type ActivityKind = "shop" | "money" | "leads" | "staff" | "notes" | "support";

interface KindRule {
  value: ActivityKind;
  label: string;
  /** Exact action names. */
  actions: readonly string[];
  /** Families named by their start, such as every support_ step. */
  prefixes: readonly string[];
}

export const ACTIVITY_KINDS: readonly KindRule[] = [
  {
    value: "shop",
    label: "Shop status and plan",
    actions: [
      "status_change", "plan_change", "change_plan", "auto_renew_toggle",
      "extend_trial", "extend_subscription", "convert_trial", "trial_withheld",
      "add_lock_orders", "force_unlock", "pause_tenant", "unpause_tenant",
      "suspend", "bulk_suspend", "reactivate", "pause_whatsapp", "resume_whatsapp", "update_tags",
      "import_products", "import_product_images", "custom_wa_step", "delete_shop", "shop_exit_reason",
      "owner_phone_changed", "owner_email_changed", "owner_login_link_sent",
    ],
    prefixes: ["trial_check_"],
  },
  {
    value: "money",
    label: "Money",
    actions: [
      "top_up_wallet", "top_up", "bulk_top_up", "take_back_topup",
      "approve_topup_request", "reject_topup_request", "update_payment_details",
      "claim_topup_request", "take_over_topup_request", "set_transfer_number", "receipt_question",
      "money_reminder", "money_day_closed",
      "receipt_reader_set", "receipt_added_by_itself", "receipt_second_look",
    ],
    prefixes: [],
  },
  {
    value: "leads",
    label: "Leads",
    actions: ["convert_lead", "build_store_for_lead", "edit_lead", "delete_lead", "reassign_lead", "import_leads", "bulk_leads"],
    // People who left the sign-up before they had a shop.
    prefixes: ["signup_start_"],
  },
  {
    value: "staff",
    label: "Staff and settings",
    actions: [
      "grant_admin_access", "remove_admin_access", "alert_device_added", "update_settings", "update_commission_config",
      "staff_pay_marked_paid", "staff_pay_paid_undone",
      "update_signup_whatsapp", "link_prime", "export_data",
      "create_demo_store", "reset_demo_store", "open_demo_store",
      "save_merchant_view", "delete_merchant_view",
      "status_part_off", "status_part_on", "status_test_alert", "staff_text_change", "trial_reminder_switch",
      // Build plan package 5: a customer's full number shown, two customers joined or split.
      "reveal_customer_phone", "customer_same_person", "customer_same_person_undone",
      "plan_change_saved", "plan_change_undone", "tool_try_on", "tool_try_end",
      "shop_message_try", "shop_message_sent", "paying_goal_set",
      // My work round 2: tasks Ali gives staff.
      "staff_task_given", "staff_task_done", "staff_task_reopened", "staff_task_cancelled",
      // Round 1 (24 Dec): tasks that repeat, the set-up call desk.
      "staff_repeat_added", "staff_repeat_ended", "setup_call_started", "setup_call_finished", "setup_delivery_prices",
    ],
    prefixes: [],
  },
  { value: "notes", label: "Notes", actions: ["add_note", "mention_in_note"], prefixes: [] },
  // Support staff look for what support did, not which support step it was.
  { value: "support", label: "Support", actions: [], prefixes: ["support_"] },
];

export function isActivityKind(value: string): value is ActivityKind {
  return ACTIVITY_KINDS.some((kind) => kind.value === value);
}

/** The kind of one step, or null for a step no kind names. */
export function activityKind(action: string): ActivityKind | null {
  const rule = ACTIVITY_KINDS.find(
    (kind) => kind.actions.includes(action) || kind.prefixes.some((prefix) => action.startsWith(prefix)),
  );
  return rule?.value ?? null;
}

/** Steps that take something away or stop a shop: the only red ones. */
const STOPS: ReadonlySet<string> = new Set([
  "delete_shop", "delete_lead", "delete_merchant_view", "remove_admin_access", "suspend", "bulk_suspend", "reject_topup_request", "take_back_topup",
]);

/** The colour of a step's mark in a list of steps: red when it stops or deletes, green for money, else quiet. */
export function stepTone(action: string, details: Record<string, unknown> | null): "red" | "green" | "grey" {
  if (STOPS.has(action)) return "red";
  if (action === "status_change" && (details?.status === "suspended" || details?.status === "cancelled")) return "red";
  return activityKind(action) === "money" ? "green" : "grey";
}

/**
 * A kind as a PostgREST `or` filter on `action`: `action.in.(a,b)` for the
 * names and `action.like.support_*` for each family (`*` is the API's `%`).
 */
export function activityKindFilter(kind: ActivityKind): string {
  const rule = ACTIVITY_KINDS.find((k) => k.value === kind);
  if (!rule) throw new Error(`Unknown activity kind: ${kind}`);
  const parts = [
    ...(rule.actions.length ? [`action.in.(${rule.actions.join(",")})`] : []),
    ...rule.prefixes.map((prefix) => `action.like.${prefix}*`),
  ];
  return parts.join(",");
}
