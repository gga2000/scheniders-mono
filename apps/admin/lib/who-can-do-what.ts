import type { AdminAction } from "@/types/admin";

/** The groups the Who can do what table shows, top to bottom. */
export const ACTION_GROUPS = ["Money", "Plans and trials", "Shops", "Sales and support", "Team and settings"] as const;
export type ActionGroup = (typeof ACTION_GROUPS)[number];

/**
 * Every console action in plain words, with its group. A Record, so a new
 * action in types/admin.ts does not build until it has a line in the table.
 */
export const ACTION_WORDS: Record<AdminAction, { label: string; group: ActionGroup }> = {
  top_up_wallet: { label: "Add money to a wallet", group: "Money" },
  adjust_balance: { label: "Fix a wallet balance", group: "Money" },
  check_payments: { label: "Approve transfer receipts", group: "Money" },
  manage_commissions: { label: "Edit commissions, mark staff pay as paid", group: "Money" },
  take_back_money: { label: "Take back money added by mistake", group: "Money" },
  change_plan: { label: "Change a shop's plan", group: "Plans and trials" },
  extend_trial: { label: "Give trial days or extra store orders", group: "Plans and trials" },
  manage_subscription: { label: "Extend a paid month", group: "Plans and trials" },
  review_trials: { label: "Act on the one-trial check", group: "Plans and trials" },
  manage_trial_reminders: { label: "Switch trial reminders on or off", group: "Plans and trials" },
  add_note: { label: "Add notes", group: "Shops" },
  manage_tags: { label: "Edit tags", group: "Shops" },
  bulk_action: { label: "Act on many shops at once", group: "Shops" },
  suspend_tenant: { label: "Put a shop on hold", group: "Shops" },
  reactivate_tenant: { label: "Bring a shop back", group: "Shops" },
  pause_whatsapp: { label: "Pause a shop's WhatsApp", group: "Shops" },
  link_prime: { label: "Link Prime", group: "Shops" },
  override_prime_link: { label: "Link Prime without the code", group: "Shops" },
  set_up_shops: { label: "Set a new shop up on the phone", group: "Shops" },
  import_products: { label: "Import products", group: "Shops" },
  delete_shops: { label: "Delete a shop for good", group: "Shops" },
  change_owner_login: { label: "Change an owner's phone or login email", group: "Shops" },
  convert_lead: { label: "Turn a lead into a shop", group: "Sales and support" },
  delete_leads: { label: "Delete leads", group: "Sales and support" },
  handle_support: { label: "Answer support chats", group: "Sales and support" },
  review_whatsapp_templates: { label: "Move custom WhatsApp messages", group: "Sales and support" },
  edit_staff_texts: { label: "Edit the staff WhatsApp texts", group: "Sales and support" },
  manage_admins: { label: "Add people and remove access", group: "Team and settings" },
  update_settings: { label: "Change settings", group: "Team and settings" },
  manage_demo_store: { label: "Reset the demo store", group: "Team and settings" },
  export_data: { label: "Export data", group: "Team and settings" },
  delete_any_saved_view: { label: "Delete others' saved views", group: "Team and settings" },
  give_staff_tasks: { label: "Give someone a task on My work", group: "Team and settings" },
  open_anyones_work: { label: "Open anyone's My work", group: "Team and settings" },
  see_full_phones: { label: "See full customer phones", group: "Sales and support" },
  view_all_stores: { label: "Open All orders and All customers", group: "Sales and support" },
};

/** The table's rows: each group with its actions, in the order above. */
export function actionRows(): Array<{ group: ActionGroup; actions: AdminAction[] }> {
  const all = Object.keys(ACTION_WORDS) as AdminAction[];
  return ACTION_GROUPS.map((group) => ({ group, actions: all.filter((a) => ACTION_WORDS[a].group === group) }));
}
