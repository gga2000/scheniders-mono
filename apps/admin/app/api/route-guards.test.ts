import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { AdminAction } from "@/types/admin";

/*
 * Security audit, 24 Dec: route-permissions.test.ts calls the handlers it
 * lists, so a new route nobody listed was never checked. This reads every
 * handler that changes something from its source: each names the permission
 * it asks for here, and a new, renamed or loosened one fails until someone
 * has looked at who may use it.
 */

const API_DIR = path.resolve(__dirname);

/** Open to every active admin on purpose. */
const ANY_ADMIN = "any admin";

const GUARDS: Record<string, AdminAction | typeof ANY_ADMIN> = {
  "admin-users/route.ts POST": "manage_admins",
  "admin-users/route.ts DELETE": "manage_admins",
  "admin/last-actors/route.ts POST": ANY_ADMIN,
  "admin/leads-table-layout/route.ts PUT": "update_settings",
  "admin/watchlist/[tenantId]/route.ts DELETE": ANY_ADMIN,
  "admin/watchlist/route.ts POST": ANY_ADMIN,
  "all-stores/customers/links/[id]/route.ts DELETE": "view_all_stores",
  "all-stores/customers/same-person/route.ts POST": "view_all_stores",
  "all-stores/reveal/route.ts POST": "view_all_stores",
  "billing/topup/route.ts POST": "top_up_wallet",
  "bulk/route.ts POST": "bulk_action",
  "demo-store/route.ts POST": "manage_demo_store",
  "export/route.ts POST": "export_data",
  "grow/goal/route.ts PUT": "update_settings",
  "grow/messages/[id]/send/route.ts POST": "update_settings",
  "grow/messages/route.ts POST": "update_settings",
  "industries/[id]/move/route.ts POST": "update_settings",
  "industries/[id]/route.ts PATCH": "update_settings",
  "industries/[id]/route.ts DELETE": "update_settings",
  "industries/route.ts POST": "update_settings",
  "leads/[id]/activities/route.ts POST": ANY_ADMIN,
  "leads/[id]/build-store/route.ts POST": "convert_lead",
  "leads/[id]/convert/route.ts POST": "convert_lead",
  "leads/[id]/follow-ups/[fid]/route.ts PATCH": ANY_ADMIN,
  "leads/[id]/follow-ups/route.ts POST": ANY_ADMIN,
  "leads/[id]/route.ts PATCH": ANY_ADMIN,
  "leads/[id]/route.ts DELETE": "delete_leads",
  "leads/analyze-profile/route.ts POST": ANY_ADMIN,
  "leads/bulk/route.ts POST": ANY_ADMIN,
  "leads/import/route.ts POST": ANY_ADMIN,
  "leads/route.ts POST": ANY_ADMIN,
  "merchants/[id]/convert-trial/route.ts POST": "manage_subscription",
  "merchants/[id]/delete/route.ts POST": "delete_shops",
  "merchants/[id]/extend-subscription/route.ts POST": "manage_subscription",
  "merchants/[id]/extend-trial/route.ts POST": "extend_trial",
  "merchants/[id]/force-unlock/route.ts POST": "manage_subscription",
  "merchants/[id]/lock-orders/route.ts POST": "extend_trial",
  "merchants/[id]/notes/route.ts POST": "add_note",
  "merchants/[id]/pause/route.ts POST": "suspend_tenant",
  "merchants/[id]/product-import/images/route.ts POST": "import_products",
  "merchants/[id]/product-import/read/route.ts POST": "import_products",
  "merchants/[id]/product-import/route.ts POST": "import_products",
  "merchants/[id]/route.ts PATCH": "change_plan",
  "merchants/[id]/tags/route.ts PUT": "manage_tags",
  "merchants/[id]/unpause/route.ts POST": "reactivate_tenant",
  "merchants/[id]/whatsapp-pause/route.ts POST": "pause_whatsapp",
  "merchants/[id]/window/calls/[callId]/route.ts PATCH": "handle_support",
  "merchants/[id]/window/calls/route.ts POST": "handle_support",
  "merchants/[id]/window/login-link/route.ts POST": "handle_support",
  "merchants/[id]/window/owner-contact/route.ts POST": "change_owner_login",
  "merchants/[id]/window/take-back/route.ts POST": "take_back_money",
  "merchants/saved-views/[id]/route.ts DELETE": ANY_ADMIN,
  "merchants/saved-views/route.ts POST": ANY_ADMIN,
  "money-desk/close/route.ts POST": "check_payments",
  "money-desk/reminder/route.ts POST": "check_payments",
  "page-opens/route.ts POST": ANY_ADMIN,
  "plans/route.ts POST": "update_settings",
  "plans/tries/route.ts POST": "update_settings",
  "plans/tries/route.ts DELETE": "update_settings",
  "plans/undo/route.ts POST": "update_settings",
  "prime-link-requests/[id]/route.ts POST": "link_prime",
  "receipt-reads/[id]/route.ts POST": "check_payments",
  "receipt-reads/route.ts PUT": "top_up_wallet",
  "seed-automation/route.ts POST": "update_settings",
  "setup/[id]/delivery-prices/route.ts POST": "set_up_shops",
  "setup/[id]/step/route.ts POST": "set_up_shops",
  "settings/payment-details/route.ts PUT": "update_settings",
  "settings/signup-whatsapp/route.ts PUT": "update_settings",
  "staff-repeats/[id]/route.ts DELETE": "give_staff_tasks",
  "staff-repeats/route.ts POST": "give_staff_tasks",
  "staff-tasks/[id]/route.ts PATCH": ANY_ADMIN,
  "staff-tasks/[id]/route.ts DELETE": "give_staff_tasks",
  "staff-tasks/route.ts POST": "give_staff_tasks",
  "staff-texts/route.ts PUT": "edit_staff_texts",
  "support/calls/route.ts POST": "handle_support",
  "support/cases/[id]/route.ts POST": "handle_support",
  "support/needs-us/route.ts POST": "handle_support",
  "support/notices/route.ts POST": "handle_support",
  "support/notices/route.ts DELETE": "handle_support",
  "support/owner/bulk/route.ts POST": "bulk_action",
  "support/owner/route.ts POST": "handle_support",
  "support/push/route.ts POST": "handle_support",
  "support/push/route.ts DELETE": "handle_support",
  "support/replies/[id]/route.ts PATCH": "handle_support",
  "support/replies/[id]/route.ts DELETE": "handle_support",
  "support/replies/route.ts POST": "handle_support",
  "support/tasks/route.ts POST": "handle_support",
  "support/view/route.ts POST": "handle_support",
  "support/view/route.ts DELETE": "handle_support",
  "system-status/parts/route.ts PUT": "update_settings",
  "system-status/test-alert/route.ts POST": "update_settings",
  "staff-pay/paid/[id]/route.ts DELETE": "manage_commissions",
  "staff-pay/paid/route.ts POST": "manage_commissions",
  "team/commissions/route.ts POST": "manage_commissions",
  "trial-checks/[id]/route.ts POST": "review_trials",
  "trials/exit-reason/route.ts POST": "handle_support",
  "trials/unfinished/mark/route.ts POST": "handle_support",
  "trials/extend/route.ts POST": "extend_trial",
  "trials/reminders/route.ts PUT": "manage_trial_reminders",
  "wallet-topup-requests/[id]/claim/route.ts POST": "check_payments",
  "wallet-topup-requests/[id]/notes/route.ts POST": "check_payments",
  "wallet-topup-requests/[id]/question/route.ts POST": "check_payments",
  "wallet-topup-requests/[id]/route.ts POST": "check_payments",
  "wallet-topup-requests/[id]/transfer-number/route.ts POST": "check_payments",
  "whatsapp/custom-templates/[id]/route.ts POST": "review_whatsapp_templates",
};

const files = readdirSync(API_DIR, { recursive: true, encoding: "utf8" })
  .map((file) => file.split(path.sep).join("/"))
  .filter((file) => file === "route.ts" || file.endsWith("/route.ts"))
  .sort();

/** The first thing the handler does decides who may use it. */
function guardOf(body: string): string | null {
  const permission = /requireAdminPermission\(\s*\w+,\s*"(\w+)"/.exec(body);
  const anyAdmin = /(?:requireAdminFromRequest|requireBearerAdmin)\(/.exec(body);
  const first = Math.min(permission?.index ?? Infinity, anyAdmin?.index ?? Infinity);
  const work = body.search(/createAdminClient\(|request\.json\(/);
  if (first === Infinity || (work !== -1 && work < first)) return null;
  return permission?.index === first ? permission[1] : ANY_ADMIN;
}

const found = files.flatMap((file) => {
  const parts = readFileSync(path.join(API_DIR, file), "utf8").split(/export async function (POST|PUT|PATCH|DELETE|GET)\b/);
  const handlers: [string, string | null][] = [];
  for (let i = 1; i < parts.length; i += 2) {
    if (parts[i] !== "GET") handlers.push([`${file} ${parts[i]}`, guardOf(parts[i + 1] ?? "")]);
  }
  return handlers;
});

describe("every changing admin route asks who is calling first", () => {
  it.each(found)("%s", (key, guard) => {
    expect(guard, `${key} must check the caller before it reads the body or the database`).not.toBeNull();
    expect(guard, `add ${key} to GUARDS with the permission it needs`).toBe(GUARDS[key]);
  });

  it("names only handlers that exist", () => {
    const known = new Set(found.map(([key]) => key));
    expect(Object.keys(GUARDS).filter((key) => !known.has(key))).toEqual([]);
  });

  it("has no handler written another way, which this and the log test would miss", () => {
    const other = files.filter((file) =>
      /export\s+(?:const|let|function|\{[^}]*)\s*\b(?:GET|POST|PUT|PATCH|DELETE)\b/.test(readFileSync(path.join(API_DIR, file), "utf8")),
    );
    expect(other).toEqual([]);
  });
});
