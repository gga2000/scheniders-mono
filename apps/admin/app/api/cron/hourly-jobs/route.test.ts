import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabaseStub, type Row } from "@/lib/supabase-stub.test-data";

/*
 * Round 15 (Reliability new 4): a failed hourly run reached Sentry only while
 * someone had a console tab open, and a stopped or unscheduled job never did.
 * Vercel's scheduler now runs the check each hour and every problem goes to
 * Sentry.
 */

const cron = vi.hoisted(() => ({ refuse: null as Response | null }));
vi.mock("@/lib/cron-auth", () => ({ requireCronAuth: () => cron.refuse }));
const sentry = vi.hoisted(() => ({ captureException: vi.fn(), flush: vi.fn(async () => true) }));
vi.mock("@sentry/nextjs", () => sentry);

let stub: ReturnType<typeof supabaseStub>;
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => stub.client }));

const { GET } = await import("./route");
const run = () => GET(new Request("https://console.test/api/cron/hourly-jobs"));

const NOW = Date.parse("2026-11-17T14:40:00Z");
/** No deleted shop has files waiting. */
const NO_FILES = { removed: 0, left: 0, stuck: 0 };
const minutesAgo = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
let nextJobId = 1;
const ran = (jobname: string | null, minutes: number, status = "succeeded", jobid = nextJobId++): Row => ({
  jobid,
  jobname,
  last_start: minutesAgo(minutes),
  last_status: status,
  last_message: status === "failed" ? "ERROR: something" : "1 row",
});

/** What the last hour's alerts came to; clean unless told otherwise. */
const alerts = (problems: { failed?: Row; refused?: Row; unheard?: Row } = {}) => ({
  failed: { count: 0, tenant_ids: [], sample: null, ...problems.failed },
  refused: { count: 0, sample: null, ...problems.refused },
  unheard: { count: 0, tenant_ids: [], channels: [], oldest_at: null, ...problems.unheard },
});

beforeEach(() => {
  cron.refuse = null;
  sentry.captureException.mockClear();
  sentry.flush.mockClear();
  stub = supabaseStub();
  stub.state.tables.tenants = [];
  stub.state.tables.subscriptions = [];
  stub.state.tables.orders = [];
  stub.state.tables.notifications = [];
  stub.state.tables.whatsapp_custom_templates = [];
  stub.state.functions.staff_cron_latest_runs = () => ({ data: [ran("lift-ended-pauses", 19), ran("refresh-lead-scores", 13)], error: null });
  stub.state.functions.staff_vercel_cron_runs = () => ({ data: [], error: null });
  stub.state.functions.admin_money_check = () => ({ data: { shops: 6, orders: 8, issues: [] }, error: null });
  stub.state.functions.alert_delivery_problems = () => ({ data: alerts(), error: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  return () => vi.useRealTimers();
});

describe("GET /api/cron/hourly-jobs", () => {
  it("sends nothing while the jobs run", async () => {
    const res = await run();
    expect(await res.json()).toEqual({ jobs: 0, pausesNotLifted: 0, trialsNotBilled: 0, renewalsMissed: 0, moneyIssues: 0, customWaWaiting: 0, alertProblems: 0, deletedShopFiles: NO_FILES });
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it("sends new orders that rang nowhere and a refused sender, each as its own issue (R-14)", async () => {
    stub.state.functions.alert_delivery_problems = () => ({
      data: alerts({ refused: { count: 2, sample: "401 unauthorized" }, unheard: { count: 2, tenant_ids: ["shop-1"], channels: ["app"], oldest_at: minutesAgo(30) } }),
      error: null,
    });
    const res = await run();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ alertProblems: 2 });
    expect(sentry.captureException.mock.calls.map(([error, context]) => [String(error), context])).toEqual([
      [
        "Error: New orders rang on no phone or computer",
        { fingerprint: ["alerts-not-delivered", "unheard"], extra: { count: 2, tenant_ids: ["shop-1"], channels: ["app"], oldest_at: minutesAgo(30) } },
      ],
      [
        "Error: The alert sender refused the database's call",
        { fingerprint: ["alerts-not-delivered", "refused"], extra: { count: 2, sample: "401 unauthorized" } },
      ],
    ]);
  });

  // Order audit F6: with the bell's own line missing, nothing else had anything to miss.
  it("sends new orders that never got a line in the shop's bell", async () => {
    const order = (id: string, minutes: number, more: Row = {}) => ({ id, tenant_id: "shop-1", created_at: minutesAgo(minutes), guide_practice: false, deleted_at: null, ...more });
    stub.state.tables.orders = [
      order("silent", 20),
      order("told", 30),
      order("lead", 31),
      order("just-now", 2),
      order("old", 90),
      order("practice", 20, { guide_practice: true }),
      order("trashed", 20, { deleted_at: minutesAgo(10) }),
    ];
    stub.state.tables.notifications = [
      { entity_type: "order", type: "order.created", entity_id: "told" },
      { entity_type: "order", type: "order.lead", entity_id: "lead" },
      { entity_type: "order", type: "order.status_changed", entity_id: "silent" },
    ];
    expect(await (await run()).json()).toMatchObject({ alertProblems: 1 });
    expect(sentry.captureException.mock.calls.map(([error, context]) => [String(error), context])).toEqual([
      [
        "Error: New orders have no line in the shop's bell",
        { fingerprint: ["alerts-not-delivered", "no_bell"], extra: { count: 1, tenant_ids: ["shop-1"], oldest_at: minutesAgo(20) } },
      ],
    ]);
  });

  it("sends every database job that missed its schedule as one issue", async () => {
    stub.state.functions.staff_cron_latest_runs = () => ({
      data: [
        ran("lift-ended-pauses", 19), ran("refresh-lead-scores", 13),
        { ...ran("promote-abandoned-carts", 60), schedule: "* * * * *" },
        { ...ran("auto-no-response", 90), schedule: "*/10 * * * *" },
      ],
      error: null,
    });
    expect(await (await run()).json()).toMatchObject({ jobs: 2 });
    expect(sentry.captureException.mock.calls.map(([error, context]) => [String(error), context])).toEqual([
      [
        "Error: Database jobs have stopped running",
        {
          fingerprint: ["hourly-job", "stopped", "database"],
          extra: { jobs: [`promote-abandoned-carts, last run ${minutesAgo(60)}`, `auto-no-response, last run ${minutesAgo(90)}`] },
        },
      ],
    ]);
  });

  it("says the hour failed when the alerts could not be read", async () => {
    stub.state.functions.alert_delivery_problems = () => ({ data: null, error: { message: "db down" } });
    const res = await run();
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ failed: ["alerts"] });
  });

  it("sends a platform cron job that stopped or failed, as its own issue (WJ-R4-02)", async () => {
    stub.state.functions.staff_vercel_cron_runs = () => ({
      data: [
        { job: "prime-sync", last_run_at: new Date(NOW - 40 * 60_000).toISOString(), last_ok_at: new Date(NOW - 40 * 60_000).toISOString(), last_status: "ok", last_message: null, every_seconds: 300 },
        { job: "billing-lock", last_run_at: new Date(NOW - 10 * 60_000).toISOString(), last_ok_at: null, last_status: "failed", last_message: "db down", every_seconds: 3600 },
      ],
      error: null,
    });
    await run();
    const sent = sentry.captureException.mock.calls.map(([err, opts]) => [String(err), opts.fingerprint]);
    expect(sent).toEqual([
      ["Error: Platform job vercel:prime-sync has stopped running", ["hourly-job", "stopped", "vercel:prime-sync"]],
      ["Error: Platform job vercel:billing-lock failed", ["hourly-job", "failed", "vercel:billing-lock"]],
    ]);
  });

  it("sends a failed run with what it said, a stopped job and an unscheduled one, each as its own issue, before it answers", async () => {
    stub.state.functions.staff_cron_latest_runs = () => ({ data: [ran("lift-ended-pauses", 80)], error: null });
    await run();
    stub.state.functions.staff_cron_latest_runs = () => ({ data: [ran("lift-ended-pauses", 19), ran("refresh-lead-scores", 13, "failed")], error: null });
    const res = await run();
    expect(await res.json()).toEqual({ jobs: 1, pausesNotLifted: 0, trialsNotBilled: 0, renewalsMissed: 0, moneyIssues: 0, customWaWaiting: 0, alertProblems: 0, deletedShopFiles: NO_FILES });

    expect(sentry.captureException.mock.calls.map(([error, context]) => [String(error), context])).toEqual([
      [
        "Error: Hourly job lift-ended-pauses has not run within the hour",
        { fingerprint: ["hourly-job", "stopped", "lift-ended-pauses"], extra: { last_run: minutesAgo(80), message: null } },
      ],
      [
        "Error: Hourly job refresh-lead-scores is not scheduled",
        { fingerprint: ["hourly-job", "not_scheduled", "refresh-lead-scores"], extra: { last_run: null, message: null } },
      ],
      [
        "Error: Hourly job refresh-lead-scores failed",
        { fingerprint: ["hourly-job", "failed", "refresh-lead-scores"], extra: { last_run: minutesAgo(13), message: "ERROR: something" } },
      ],
    ]);
    expect(sentry.flush).toHaveBeenCalledTimes(2);
    expect(sentry.flush.mock.invocationCallOrder[1]).toBeGreaterThan(sentry.captureException.mock.invocationCallOrder[2]);
  });

  // R3-WH-02: a failed run of any other active job reaches Sentry the same
  // way, one issue per job.
  it("sends a failed run of any other database job as its own issue", async () => {
    stub.state.functions.staff_cron_latest_runs = () => ({
      data: [ran("lift-ended-pauses", 19), ran("refresh-lead-scores", 13), ran("promote-abandoned-carts", 1, "failed")],
      error: null,
    });
    const res = await run();
    expect((await res.json()).jobs).toBe(1);
    expect(sentry.captureException.mock.calls.map(([error, context]) => [String(error), context])).toEqual([
      [
        "Error: Database job promote-abandoned-carts failed",
        { fingerprint: ["hourly-job", "failed", "promote-abandoned-carts"], extra: { last_run: minutesAgo(1), message: "ERROR: something" } },
      ],
    ]);
  });

  // pg_cron allows a job with no name: its row threw on the parse, so the
  // whole check failed every hour. It is read, and named by its jobid.
  it("reads a job with no name, and sends its failed run named by its jobid", async () => {
    stub.state.functions.staff_cron_latest_runs = () => ({
      data: [ran("lift-ended-pauses", 19), ran("refresh-lead-scores", 13), ran(null, 2, "failed", 12), ran(null, 2, "succeeded", 13)],
      error: null,
    });
    const res = await run();
    expect(res.status).toBe(200);
    expect((await res.json()).jobs).toBe(1);
    expect(sentry.captureException.mock.calls.map(([error, context]) => [String(error), context])).toEqual([
      [
        "Error: Database job #12 failed",
        { fingerprint: ["hourly-job", "failed", "#12"], extra: { last_run: minutesAgo(2), message: "ERROR: something" } },
      ],
    ]);
  });

  it("sends the paused customer shops the lift missed, by id only", async () => {
    stub.state.tables.tenants = [
      { id: "a", business_name: "Shop a", status: "limited", is_demo: false, is_prospect: false, restrictions: { paused_until: minutesAgo(90) } },
      { id: "b", business_name: "Shop b", status: "limited", is_demo: false, is_prospect: false, restrictions: { paused_until: minutesAgo(20) } },
      { id: "demo", business_name: "Demo", status: "limited", is_demo: true, is_prospect: false, restrictions: { paused_until: minutesAgo(90) } },
    ];
    expect(await (await run()).json()).toEqual({ jobs: 0, pausesNotLifted: 1, trialsNotBilled: 0, renewalsMissed: 0, moneyIssues: 0, customWaWaiting: 0, alertProblems: 0, deletedShopFiles: NO_FILES });
    expect(sentry.captureException).toHaveBeenCalledWith(new Error("Paused shops past their end were not lifted"), {
      fingerprint: ["hourly-pause-not-lifted"],
      extra: { shops: 1, tenant_ids: ["a"] },
    });
  });

  // Round 20: the renewal runs on the platform, its own Sentry monitor has
  // never checked in, and the bell shows a missed shop only to a console that
  // is open. A missed run now reaches Sentry from here.
  it("sends the trials and months the daily renewal job missed, by id only", async () => {
    const shop = (status: string) => ({ business_name: "Shop", status, plan: "starter", is_demo: false, is_prospect: false });
    stub.state.tables.subscriptions = [
      { id: "s1", tenant_id: "t1", status: "active", plan: "starter", current_period_end: minutesAgo(26 * 60), tenants: shop("active") },
      { id: "s2", tenant_id: "t2", status: "active", plan: "starter", current_period_end: minutesAgo(30 * 60), tenants: shop("active") },
      { id: "s3", tenant_id: "t3", status: "trialing", plan: "starter", current_period_end: minutesAgo(40 * 60), tenants: shop("trial") },
      // Due at 03:00 and not yet a day late: the next run takes it.
      { id: "s4", tenant_id: "t4", status: "active", plan: "starter", current_period_end: minutesAgo(20 * 60), tenants: shop("active") },
    ];
    expect(await (await run()).json()).toEqual({ jobs: 0, pausesNotLifted: 0, trialsNotBilled: 1, renewalsMissed: 2, moneyIssues: 0, customWaWaiting: 0, alertProblems: 0, deletedShopFiles: NO_FILES });
    expect(sentry.captureException.mock.calls.map(([error, context]) => [String(error), context])).toEqual([
      [
        "Error: Trials past their end were never billed",
        { fingerprint: ["daily-renewal-missed", "trial"], extra: { shops: 1, tenant_ids: ["t3"], oldest_end: minutesAgo(40 * 60) } },
      ],
      [
        "Error: Months past their end were not renewed",
        { fingerprint: ["daily-renewal-missed", "month"], extra: { shops: 2, tenant_ids: ["t1", "t2"], oldest_end: minutesAgo(30 * 60) } },
      ],
    ]);
    expect(sentry.flush.mock.invocationCallOrder[0]).toBeGreaterThan(sentry.captureException.mock.invocationCallOrder[1]);
  });

  // Fee audit round 1 (F-02): nothing re-checked the money. Each kind of
  // mismatch is its own issue, by id and order number only, while it lasts.
  it("sends each kind of money mismatch as its own issue, by id and reference only", async () => {
    const issue = (tenant: string, kind: string, ref: string) => ({
      kind,
      tenant_id: tenant,
      display_id: 100165,
      business_name: "Shop",
      ref,
      expected_iqd: 55,
      found_iqd: 0,
      at: minutesAgo(30),
    });
    stub.state.functions.admin_money_check = () => ({
      data: {
        issues: [
          issue("t1", "fee_missing", "4261102017"),
          issue("t2", "fee_missing", "4261102018"),
          issue("t1", "fee_missing", "4261102019"),
          issue("t3", "wallet_sum", "w3"),
          // The rules give a converted lead its first month: no alarm.
          issue("t4", "month_from_lead", "sub-4"),
        ],
      },
      error: null,
    });
    expect(await (await run()).json()).toEqual({ jobs: 0, pausesNotLifted: 0, trialsNotBilled: 0, renewalsMissed: 0, moneyIssues: 4, customWaWaiting: 0, alertProblems: 0, deletedShopFiles: NO_FILES });
    expect(sentry.captureException.mock.calls.map(([error, context]) => [String(error), context])).toEqual([
      [
        "Error: Money check: Delivered orders with no fee",
        { fingerprint: ["money-check", "fee_missing"], extra: { issues: 3, tenant_ids: ["t1", "t2"], refs: ["4261102017", "4261102018", "4261102019"] } },
      ],
      ["Error: Money check: Wallets that do not add up", { fingerprint: ["money-check", "wallet_sum"], extra: { issues: 1, tenant_ids: ["t3"], refs: ["w3"] } }],
    ]);
    expect(sentry.flush.mock.invocationCallOrder[0]).toBeGreaterThan(sentry.captureException.mock.invocationCallOrder[1]);
  });

  // Security week E-05: a shop pays for its own message up front, and nothing
  // told anyone when a request sat in the queue, on us or on Meta.
  it("sends the paid custom WhatsApp messages left waiting over 3 days, on us and on Meta, by id only", async () => {
    const request = (id: string, tenant: string, status: string, createdHoursAgo: number, sentHoursAgo: number | null = null) => ({
      id,
      tenant_id: tenant,
      status,
      created_at: minutesAgo(createdHoursAgo * 60),
      sent_to_meta_at: sentHoursAgo === null ? null : minutesAgo(sentHoursAgo * 60),
    });
    stub.state.tables.whatsapp_custom_templates = [
      request("r1", "t1", "review", 80),
      request("r2", "t1", "review", 100),
      // Two days old: still in time.
      request("r3", "t2", "review", 48),
      // Asked for long ago, but submitted to Meta a day ago: waiting on Meta counts from the submission.
      request("m1", "t3", "at_meta", 200, 24),
      request("m2", "t4", "at_meta", 200, 90),
      // Ended or live: not waiting on anyone.
      request("l1", "t5", "live", 500, 400),
      request("d1", "t5", "declined", 500),
    ];
    expect(await (await run()).json()).toEqual({
      jobs: 0,
      pausesNotLifted: 0,
      trialsNotBilled: 0,
      renewalsMissed: 0,
      moneyIssues: 0,
      customWaWaiting: 3,
      alertProblems: 0,
      deletedShopFiles: NO_FILES,
    });
    expect(sentry.captureException.mock.calls.map(([error, context]) => [String(error), context])).toEqual([
      [
        "Error: Custom WhatsApp messages waiting over 3 days for us to submit them",
        {
          fingerprint: ["custom-whatsapp-waiting", "review"],
          extra: { requests: 2, request_ids: ["r2", "r1"], tenant_ids: ["t1"], oldest_since: minutesAgo(100 * 60) },
        },
      ],
      [
        "Error: Custom WhatsApp messages waiting over 3 days for Meta's answer",
        {
          fingerprint: ["custom-whatsapp-waiting", "at_meta"],
          extra: { requests: 1, request_ids: ["m2"], tenant_ids: ["t4"], oldest_since: minutesAgo(90 * 60) },
        },
      ],
    ]);
  });

  it("sends the files of deleted shops that failed every try, and leaves them for a person", async () => {
    stub.state.tables.staff_shop_delete_files = [
      { bucket_id: "receipts", name: "t9/a.jpg", deleted_tenant_id: "t9", tries: 5, queued_at: minutesAgo(600) },
      { bucket_id: "receipts", name: "t9/b.jpg", deleted_tenant_id: "t9", tries: 5, queued_at: minutesAgo(600) },
    ];
    expect((await (await run()).json()).deletedShopFiles).toEqual({ removed: 0, left: 0, stuck: 2 });
    expect(sentry.captureException.mock.calls.map(([error, context]) => [String(error), context])).toEqual([
      [
        "Error: Files of deleted shops failed to delete 5 times",
        { fingerprint: ["deleted-shop-files-stuck"], extra: { files: 2, table: "staff_shop_delete_files" } },
      ],
    ]);
  });

  it("fails out loud when the custom WhatsApp queue cannot be read", async () => {
    stub.state.failing.add("whatsapp_custom_templates");
    expect((await run()).status).toBe(500);
    expect(console.error).toHaveBeenCalledWith("Scheduled hourly check failed (custom WhatsApp):", { message: "connection lost" });
  });

  it("fails out loud when the money check cannot run", async () => {
    stub.state.functions.admin_money_check = () => ({ data: null, error: { message: "canceling statement due to statement timeout" } });
    const res = await run();
    expect(res.status).toBe(500);
    expect(console.error).toHaveBeenCalledWith("Scheduled hourly check failed (money):", { message: "canceling statement due to statement timeout" });
  });

  it("fails out loud when the check cannot read, so Sentry hears of that too", async () => {
    stub.state.functions.staff_cron_latest_runs = () => ({ data: null, error: { message: "permission denied" } });
    const res = await run();
    expect(res.status).toBe(500);
    expect(console.error).toHaveBeenCalledWith("Scheduled hourly check failed (jobs):", { message: "permission denied" });
    expect(sentry.flush).toHaveBeenCalled();
  });

  // 24 Dec 2026: one check that could not run hid what every other one found.
  it("still sends what the other checks found when one cannot run, and answers that it failed", async () => {
    stub.state.functions.admin_money_check = () => ({ data: null, error: { message: "statement timeout" } });
    stub.state.functions.staff_cron_latest_runs = () => ({ data: [ran("lift-ended-pauses", 80), ran("refresh-lead-scores", 13)], error: null });
    const res = await run();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Some hourly checks could not run", failed: ["money"] });
    expect(sentry.captureException.mock.calls.map(([error]) => String(error))).toEqual(["Error: Hourly job lift-ended-pauses has not run within the hour"]);
    expect(sentry.flush).toHaveBeenCalled();
  });

  it("reads nothing when the guard refuses", async () => {
    cron.refuse = new Response(null, { status: 401 });
    expect((await run()).status).toBe(401);
    expect(stub.state.rpcCalls).toEqual([]);
  });
});

/** The middleware lets /api/cron/* through with no staff session: every route there must check the scheduler's secret, first. */
describe("the scheduled checks' routes", () => {
  const CRON_DIR = path.resolve(__dirname, "..");
  const routes = readdirSync(CRON_DIR, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith("route.ts"));

  it.each(routes)("%s checks the secret before anything else, and only answers reads", (file) => {
    const src = readFileSync(path.join(CRON_DIR, file), "utf8");
    expect(src).not.toMatch(/export async function (POST|PUT|PATCH|DELETE)\b/);
    const body = src.split(/export async function GET\(request: Request\) \{/)[1] ?? "";
    expect(body.trimStart()).toMatch(/^const refused = requireCronAuth\(request\);\s*if \(refused\)/);
  });
});
