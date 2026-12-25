import type { AdminRole, AdminAction } from "@/types/admin";

/**
 * The single source of truth for what each admin-console role may do. API
 * routes enforce it through `requireAdminPermission` (lib/api-auth.ts); the
 * middleware only checks "is an active admin", so any mutation that is not
 * open to every admin must name its action here.
 *
 *   extend_trial        — give a shop more trial days, or more store orders
 *                         while it is locked. Super admins only since 16 Dec
 *                         2026 (Ali: only he gives trial days and extra store
 *                         orders); support staff had it before.
 *   manage_subscription — extend a paid subscription / convert a trial to
 *                         paid (grants paid time without a payment).
 *   manage_tags         — overwrite a merchant's tags. Open to support_staff
 *                         on purpose: tags are the team's working labels and
 *                         move no money, plan or subscription state.
 *   manage_commissions  — edit commission configs, mark a month's staff pay as paid.
 *   convert_lead        — turn a sales lead into a live merchant on the
 *                         starter plan (30-day subscription row, 14-day trial
 *                         clock). Open to support_staff on purpose: closing a
 *                         lead is the sales team's job and it is what earns
 *                         their commission. The plan is not caller-chosen;
 *                         upgrading afterwards is `change_plan`.
 *   delete_leads        — delete sales leads, one or in bulk. Super admins
 *                         only: a deleted lead takes its history with it.
 *   update_settings     — also covers the industry list leads are sorted by.
 *   link_prime          — approve a shop's Prime link (the shop's own check
 *                         found the account; a Prime shop must be picked),
 *                         which tells the shop. Open to support_staff:
 *                         linking couriers is day-to-day onboarding work. On
 *                         its own it links only an account the shop proved
 *                         with its WhatsApp code and no other shop holds;
 *                         support staff still see every request in the queue.
 *   override_prime_link — staff decisions a code or another shop would
 *                         otherwise make (F-01, D-01): link a shop to a Prime
 *                         account another shop already holds, and every link
 *                         of an existing account the shop did not prove with
 *                         its code, whatever the reason: a code can still
 *                         reach the owner, wrong tries locked its codes, or
 *                         no code can reach it (needs_review: no mobile on
 *                         the account, or the WhatsApp code switch is off,
 *                         which makes it every request). The super admin
 *                         phones the number on the Prime account first and
 *                         writes who answered (10 characters or more).
 *                         Super admins only: two shops on one Prime account
 *                         share its payments and deliveries, and the code is
 *                         what proves an account is the shop's.
 *                         approve_prime_link_request checks this flag AND an
 *                         active super admin row in admin_users itself.
 *   handle_support      — read merchant support conversations, reply, take
 *                         ownership and mark them solved. Open to both roles:
 *                         answering merchants is the support team's job.
 *   pause_whatsapp      — pause or resume one shop's automatic WhatsApp
 *                         messages. Super admins only: every shop sends from
 *                         one number, and resuming a shop whose messages
 *                         mostly fail risks that number for all of them.
 *   check_payments      — approve or refuse a shop's transfer receipt (Fermi
 *                         B3): approving adds what really arrived to the
 *                         shop's wallet, refusing tells the shop why. Open to
 *                         support_staff on purpose: the handoff gives transfers
 *                         to Karrar (Mohammed backs up). Each request credits
 *                         once, under its own key, and every decision is in
 *                         the staff log. A top-up without a receipt stays
 *                         `top_up_wallet`, super admins only.
 *   manage_demo_store   — create the demo store (Fermi B13), reset its data,
 *                         and open it signed in as its owner. Super admins
 *                         only: a reset wipes the store, and the open link
 *                         is a sign-in.
 *   manage_admins       — give or take away a person's console access and
 *                         set their role. Super admins only: a support login
 *                         that could do this could make itself super admin.
 *   review_trials       — act on the one-trial check (Fermi B5): give a
 *                         flagged store its trial back, end a flagged
 *                         store's trial, or mark the row checked, each with a
 *                         reason in the staff log. Open to support_staff on
 *                         purpose: the handoff gives the triage to Mohammed,
 *                         and every step can be undone (giving a trial back
 *                         is the same move as extend_trial).
 *   import_products     — add a shop's products from the Excel or CSV file
 *                         it sent (Fermi B12 item 7, the setup service). Open
 *                         to support_staff on purpose: setting shops up is
 *                         the team's onboarding work. It only adds products
 *                         (never changes or removes one), each import is in
 *                         the staff log, and the shop can delete what it does
 *                         not want.
 *   review_whatsapp_templates — move a shop's paid custom WhatsApp message
 *                         along (copy it into Interakt, mark it sent to Meta,
 *                         approved with Meta's category, or rejected / declined
 *                         with the reason the shop reads, which refunds the
 *                         shop once), and take a live one down without a
 *                         refund. Open to support_staff on purpose: it is
 *                         day-to-day Interakt work, a refund only returns the
 *                         shop's own payment for that message, and every step
 *                         is in the staff log. Taking a live message down
 *                         WITH a refund also needs top_up_wallet (super
 *                         admins): there the money goes back by staff's own
 *                         choice, not by a rule. The route and the database
 *                         (admin_custom_whatsapp_template_step, from
 *                         admin_users) both check it (round 4, N4).
 *   delete_shops        — delete a shop for good: its orders, products,
 *                         customers, files, wallet and the logins that belong
 *                         to no other shop (Ali, 3 Dec 2026). Super admins
 *                         only: it cannot be undone. The staff member types
 *                         the shop number and a reason; a shop that moved
 *                         real money also needs an extra tick. The demo
 *                         store, the internal plan shop and the test-login
 *                         shop are never deleted. admin_delete_shop checks an
 *                         active super admin row in admin_users itself and
 *                         keeps a short record plus the staff log line.
 *   extend_trial        — give a shop trial days, or a locked store more
 *                         storefront orders. Super admins only (Ali, 16 Dec
 *                         2026: "only me"); until then support staff had it.
 *                         admin_extend_trial and admin_add_lock_orders check
 *                         an active super admin row themselves
 *                         (20261216020100), and giving a flagged store its
 *                         trial back (review_trials) goes through the same
 *                         function, so the route asks for both.
 *   edit_staff_texts    — change the wording of the WhatsApp texts every
 *                         staff member sends owners. Super admins only.
 *   manage_trial_reminders — switch an automatic trial reminder on or off.
 *                         Super admins only: one switch messages every
 *                         trial shop.
 *   give_staff_tasks    — give a staff member a task on My work (and take
 *                         it back). Super admins only (Ali, 16 Dec).
 *   set_up_shops        — the Set-up calls page (round 1, 24 Dec 2026): go
 *                         through a new shop's five set-up steps with the
 *                         owner on the phone, and save its first delivery
 *                         prices. Both roles: calling new shops is support's
 *                         work. The database refuses to change prices a shop
 *                         already has.
 *   delete_any_saved_view — delete a Merchants saved view another staff
 *                         member made (admin_saved_views). Everyone deletes
 *                         their own; a team view someone else made is only
 *                         taken down by a super admin, so one login cannot
 *                         empty the team's list.
 *   open_anyones_work   — open another staff member's My work page (build
 *                         plan, package 4: Ali has a person switch). Super
 *                         admins only; everyone reads their own.
 *   see_full_phones     — see customer phones in full, and their address, in
 *                         the top search. Super admins only: support staff
 *                         get them half hidden (0770 ••• 4412), hidden in the
 *                         database so a full number never reaches their
 *                         browser (build plan, packages 4 and 5).
 *   take_back_money     — take back money a staff member added by hand by
 *                         mistake (admin app package 3, idea 7): within 30
 *                         minutes, once, only while it is not spent. Super
 *                         admins only (Ali, 16 Dec 2026); the database
 *                         function admin_take_back_topup checks the same.
 *   change_owner_login  — change a shop owner's phone number or login email
 *                         from the shop window (package 3, idea 26). Super
 *                         admins only (Ali); admin_change_owner_contact checks
 *                         the same and logs the old and new value.
 *   view_all_stores     — the All orders and All customers pages (build plan
 *                         package 5): every shop's orders and customers in
 *                         one place, phones half hidden, "Show number" and
 *                         "Same person" logged. Super admins only (Ali, 16
 *                         Dec): shops never see each other's customers, and
 *                         neither does a support login. The database
 *                         functions check an active super admin again for
 *                         every write.
 */
const ROLE_PERMISSIONS: Record<AdminRole, Set<AdminAction>> = {
  super_admin: new Set([
    "top_up_wallet",
    "adjust_balance",
    "change_plan",
    "extend_trial",
    "suspend_tenant",
    "reactivate_tenant",
    "add_note",
    "bulk_action",
    "export_data",
    "update_settings",
    "manage_subscription",
    "manage_tags",
    "manage_commissions",
    "convert_lead",
    "delete_leads",
    "link_prime",
    "override_prime_link",
    "handle_support",
    "pause_whatsapp",
    "check_payments",
    "manage_demo_store",
    "manage_admins",
    "review_trials",
    "import_products",
    "review_whatsapp_templates",
    "delete_shops",
    "delete_any_saved_view",
    "open_anyones_work",
    "see_full_phones",
    "edit_staff_texts",
    "manage_trial_reminders",
    "take_back_money",
    "change_owner_login",
    "view_all_stores",
    "give_staff_tasks",
    "set_up_shops",
  ]),
  support_staff: new Set([
    "add_note",
    "export_data",
    "manage_tags",
    "convert_lead",
    "link_prime",
    "handle_support",
    "check_payments",
    "review_trials",
    "import_products",
    "review_whatsapp_templates",
    "set_up_shops",
  ]),
};

export function hasPermission(role: AdminRole, action: AdminAction): boolean {
  return ROLE_PERMISSIONS[role]?.has(action) ?? false;
}
