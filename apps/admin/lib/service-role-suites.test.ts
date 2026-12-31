import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/*
 * Build plan base (16 Dec): the Subscriptions list failed for a day (14 Dec)
 * because its function was tried as the database owner, who may read
 * auth.users, and the admin app calls as the service role, which may not.
 * From this date on, every function a migration creates is called in a
 * database behaviour suite (packages/supabase/tests/behaviour) after
 * SET LOCAL ROLE service_role, so CI runs it with the admin app's own
 * rights. Trigger and event trigger functions cannot be called, so they are left out.
 */

const ROOT = path.resolve(__dirname, "../../../packages/supabase");
const MIGRATIONS_DIR = path.join(ROOT, "migrations");
const SUITES_DIR = path.join(ROOT, "tests/behaviour");

/** The first migration this rule reads. */
const CHECKED_FROM = "20261216000000";

/** Never called by the admin app. shield_report_wrong runs as the signed-in merchant in support-view.test.sql. */
const MERCHANT_APP = new Set([
  "shield_report_wrong",
  // The shop's own trial report, called by a signed-in member (trial-report.test.sql).
  "my_trial_report",
  // Only pg_cron gives a ready shop its extra days (first-order-days.test.sql).
  "give_first_order_days",
  // Called by a signed-in member, as the authenticated role in shop-day and shop-records.test.sql.
  "get_shop_day", "get_shop_records", "get_shop_road",
  // Called by a signed-in member; tried in order-money, payroll, products-sold and price-test-report.test.sql.
  "merge_orders_atomic", "split_order_atomic", "payroll_order_facts", "run_payroll", "void_payroll", "get_product_sales", "price_test_report",
  // The shop's own renewal switch, tried as a signed-in member in shop-renewal.test.sql.
  "set_shop_renewal",
  // Called by a signed-in member, as the authenticated role in win-back-desk.test.sql.
  "win_back_today", "win_back_mark", "win_back_undo", "win_back_save_message", "win_back_contacts", "win_back_allow_again", "win_back_stopped",
  // Called by a signed-in member; tried in product-tools, store-publish and store-sync-rev.test.sql.
  "cost_rises", "keep_prices_after_cost_rise", "product_report", "save_product_sheet", "set_product_prices", "swap_product_main_photo", "publish_store_config_v2",
  // Called by a signed-in member; tried in stock-tab and purchase-order-draft.test.sql.
  "stock_pulse", "stock_exit_months", "stock_exit_lines", "create_purchase_order",
  // Called by a signed-in admin, as the authenticated role in ad-products.test.sql.
  "link_ads", "product_ad_limits", "ads_low_stock",
  // Wholesale: called by a signed-in member, all of them as the authenticated role in wholesale.test.sql (parts 11 to 21).
  "wholesale_home", "wholesale_account", "wholesale_lists", "wholesale_paper", "wholesale_goods", "wholesale_money", "wholesale_report",
  "wholesale_save_shop", "wholesale_mark_shop", "wholesale_save_list", "wholesale_set_stage", "wholesale_save_payment", "wholesale_correct_payment",
  "wholesale_move_payment", "wholesale_unmove_payment", "wholesale_save_return", "wholesale_void", "wholesale_save_prices", "wholesale_set_special",
  "wholesale_save_count", "wholesale_set_link", "wholesale_asks_waiting", "wholesale_answer_ask", "wholesale_save_rate", "wholesale_undo_rate",
  "wholesale_set_shutter", "wholesale_save_plan", "wholesale_mark_plan", "wholesale_melt", "wholesale_fresh_open", "wholesale_save_fresh", "wholesale_mark_fresh",
  "wholesale_sides", "wholesale_bill", "wholesale_save_bill", "wholesale_void_bill", "wholesale_set_bill_due", "wholesale_pay_bill", "wholesale_void_bill_pay",
  "wholesale_set_cash", "wholesale_save_goal", "wholesale_mark_goal",
  // Their parts, closed to every member: only the functions above call them.
  "wholesale_is_open", "wholesale_today", "wholesale_book", "wholesale_lots", "wholesale_discount_share", "wholesale_specials",
  "wholesale_stock_short", "wholesale_stock_move", "wholesale_goods_of", "wholesale_adds", "wholesale_counted_after", "wholesale_items",
  "wholesale_link_goods", "wholesale_link_shop", "wholesale_plain_price", "wholesale_price_for", "wholesale_put_costs", "wholesale_rules",
  "wholesale_tell", "wholesale_trial", "wholesale_trial_since", "wholesale_void_count", "wholesale_waiting_asks",
  "wholesale_plan_card", "wholesale_plan_state", "wholesale_bill_goods", "wholesale_bill_in", "wholesale_bill_out", "wholesale_bill_made",
  // Called by a signed-in admin, as the authenticated role in store-looks.test.sql.
  "change_store_look",
  // Called by the signed-in shop at the till (use-till.ts), never by a server. till_overview is tried in till-sale.test.sql.
  "till_overview", "till_payout", "till_tester_open",
  // Called by a signed-in member; tried in piece-check, price-lists and sorry-credit.test.sql.
  "make_piece_stickers", "sticker_product", "copied_pieces", "my_price_lists", "save_price_list", "change_price_list_link",
  "customer_credit_card", "give_customer_credit", "take_back_customer_credit", "customer_credit_book", "set_customer_credit_rules",
  // No app role may call these: another function or pg_cron does (cash-on-the-road, payroll, public-stats, win-back-desk, stock-tab, ad-products,
  // sorry-credit, admin-daily-work, shop-window and photo-edits.test.sql).
  "cash_on_the_road_core", "payroll_settled_orders", "refresh_tenant_public_stats", "win_back_allowed", "stock_pulse_rows", "stock_exit_rows",
  "ads_live_products", "ads_low_stock_rows", "alert_ads_low_stock", "take_customer_credit", "spend_customer_credit", "order_credit_asked",
  "staff_task_ring", "support_call_answer",
  "offer_photo_in_config", "photo_change_numbers", "photo_test_shows_old", "photo_test_winner", "undo_photo_change",
]);

const SET_ROLE = /set\s+local\s+role\s+service_role/i;

function newFunctions(): { file: string; name: string }[] {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((name) => /^\d{14}_.*\.sql$/.test(name) && name >= CHECKED_FROM)
    .sort()
    .map((file) => ({ file, sql: readFileSync(path.join(MIGRATIONS_DIR, file), "utf8").replace(/--[^\n]*/g, "") }));
  // A function a later migration dropped and nothing made again is gone.
  const droppedAfter = (name: string, file: string) =>
    files.some((f) => f.file > file && new RegExp(`drop\\s+function\\s+(?:if\\s+exists\\s+)?(?:public\\.)?${name}\\s*\\(`, "i").test(f.sql)
      && !new RegExp(`create\\s+(?:or\\s+replace\\s+)?function\\s+(?:public\\.)?${name}\\s*\\(`, "i").test(f.sql));
  return files
    .flatMap(({ file, sql }) => {
      return [...sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?"?(\w+)"?\s*\(([\s\S]*?)returns\s+(\w+)/gi)]
        .filter((m) => !["trigger", "event_trigger"].includes(m[3]?.toLowerCase() ?? ""))
        .map((m) => ({ file, name: m[1]?.toLowerCase() ?? "" }))
        .filter(({ name }) => !MERCHANT_APP.has(name) && !droppedAfter(name, file));
    });
}

/** Each suite's text after its first SET LOCAL ROLE service_role: what runs with the admin app's rights. */
function asServiceRole(): string[] {
  return readdirSync(SUITES_DIR)
    .filter((name) => name.endsWith(".test.sql"))
    .map((name) => readFileSync(path.join(SUITES_DIR, name), "utf8"))
    .flatMap((sql) => {
      const at = sql.search(SET_ROLE);
      return at < 0 ? [] : [sql.slice(at).toLowerCase()];
    });
}

describe("new database functions run as the service role in a suite", () => {
  const suites = asServiceRole();
  const functions = newFunctions();

  it("reads the suites", () => {
    expect(suites.length).toBeGreaterThan(0);
  });

  it.each(functions.map((f) => [f.name, f.file]))("%s (%s)", (name) => {
    expect(
      suites.some((sql) => new RegExp(`\\b${name}\\s*\\(`).test(sql)),
      `${name}: call it after SET LOCAL ROLE service_role in a packages/supabase/tests/behaviour suite`,
    ).toBe(true);
  });
});
