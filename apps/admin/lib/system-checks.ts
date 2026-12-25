import { storeAddress } from "@scheniders/shared/store-address";
import type { ZodType } from "zod";
import type { createAdminClient } from "@/lib/admin-supabase";
import { checkHourlyJobs } from "@/lib/hourly-check";
import { jobLabel } from "@/lib/hourly-jobs";
import {
  factLine,
  judgeJobs,
  judgeLists,
  judgeOrders,
  judgePhone,
  judgePrime,
  judgeReceipts,
  judgeStore,
  judgeWhatsapp,
  rehearsalSchema,
  signalsSchema,
  STORE_HARD_MS,
  type CheckDetail,
  type CheckoutFault,
  type Judged,
  type ListTry,
  type Part,
  type PartState,
  type StoreTry,
} from "@/lib/system-status";
import { trialTracksSchema } from "@/lib/trial-tracks";

type Db = ReturnType<typeof createAdminClient>;

/** One row for system_record_checks. */
export interface CheckRow {
  part: Part;
  state: PartState;
  fact: string;
  detail: CheckDetail;
}

/**
 * The lists the admin app reads most, called exactly as their pages call
 * them, with the app's own (service role) rights: a list that fails here
 * fails for staff. 14 Dec: the Subscriptions list failed for a day this way.
 * Each entry names the page it feeds. `shape` is what that page can read: 24
 * Dec, one shop's empty step made the page refuse a list that had answered
 * fine, so Trials was broken while this check stayed green.
 */
const LISTS: ReadonlyArray<{ name: string; call: (db: Db) => PromiseLike<{ data: unknown; error: unknown }>; shape?: ZodType }> = [
  { name: "Subscriptions", call: (db) => db.rpc("admin_subscription_desk", { _state: null, _search: null, _plan: null, _limit: 1, _offset: 0 }) },
  { name: "Payments to check", call: (db) => db.rpc("admin_topup_queue") },
  { name: "Shops at risk", call: (db) => db.rpc("admin_locked_shops") },
  { name: "Support, shops needing us", call: (db) => db.rpc("support_shops_needing_us") },
  { name: "Support tasks", call: (db) => db.rpc("support_tasks_due") },
  { name: "Wallets running out", call: (db) => db.rpc("admin_shops_needing_money") },
  { name: "Trials", call: (db) => db.rpc("admin_trial_pipeline") },
  { name: "Trials, 7-day track", call: (db) => db.rpc("admin_trial_tracks"), shape: trialTracksSchema },
  { name: "Weekly numbers", call: (db) => db.rpc("admin_weekly_dashboard", { p_weeks: 1 }) },
  { name: "Paying shops", call: (db) => db.rpc("admin_paying_merchants", { p_months: 1 }) },
  {
    name: "All orders",
    call: (db) =>
      db.rpc("admin_all_orders", { _tenant_id: null, _gov: null, _group: null, _search: null, _range: "all", _before_at: null, _before_id: null, _limit: 40, _now: new Date().toISOString() }),
  },
];

async function timeList(db: Db, list: (typeof LISTS)[number]): Promise<ListTry> {
  const start = performance.now();
  try {
    const { data, error } = await list.call(db);
    const ms = Math.round(performance.now() - start);
    return { name: list.name, ok: !error && (list.shape?.safeParse(data).success ?? true), ms };
  } catch {
    return { name: list.name, ok: false, ms: Math.round(performance.now() - start) };
  }
}

/** Every list above, read once: down when one fails or answers something its page cannot read. */
export async function checkAdminLists(db: Db): Promise<Judged> {
  return judgeLists(await Promise.all(LISTS.map((list) => timeList(db, list))));
}

/** Opens the demo store's front page once, as a shopper's phone would, timed. */
async function openStoreOnce(url: string, fetcher: typeof fetch): Promise<StoreTry> {
  const start = performance.now();
  try {
    const res = await fetcher(url, {
      redirect: "follow",
      cache: "no-store",
      headers: { "user-agent": "FermiStatusCheck/1.0" },
      signal: AbortSignal.timeout(STORE_HARD_MS + 2000),
    });
    // Read the page: a store that answers 200 but never sends its body is not working.
    await res.arrayBuffer();
    return { status: res.status, ms: Math.round(performance.now() - start) };
  } catch {
    return { status: null, ms: Math.round(performance.now() - start) };
  }
}

/** The store check: one try, and a second when the first failed or was past the hard limit. */
async function storeTries(slug: string | null, fetcher: typeof fetch): Promise<StoreTry[] | null> {
  if (!slug) return null;
  const url = `https://${storeAddress(slug)}/`;
  const first = await openStoreOnce(url, fetcher);
  if (first.status !== null && first.status < 400 && first.ms <= STORE_HARD_MS) return [first];
  return [first, await openStoreOnce(url, fetcher)];
}

/**
 * Whether the demo store can take an order now. Two halves: the database
 * places one and takes it back (system_rehearse_order), and the store's order
 * route answers its warm-up, so its code and settings loaded. The route is not
 * posted to: only a person's browser may (BotID). Asked twice before it is
 * called broken, so a restart is not an alarm.
 */
export async function checkoutFault(db: Db, slug: string | null, fetcher: typeof fetch): Promise<CheckoutFault> {
  if (!slug) return null;
  const once = async (): Promise<CheckoutFault> => {
    const [rehearsal, route] = await Promise.all([
      db.rpc("system_rehearse_order"),
      openStoreOnce(`https://${storeAddress(slug)}/api/checkout/orders`, fetcher),
    ]);
    if (rehearsal.error) return rehearsal.error.message;
    const answer = rehearsalSchema.parse(rehearsal.data);
    if (answer && !answer.ok) return answer.error ?? "the order was refused";
    if (route.status === null) return "the order route does not answer";
    return route.status < 400 ? null : `the order route answers error ${route.status}`;
  };
  return (await once()) === null ? null : once();
}

/** The newest refused send and the newest good one, as /api/whatsapp-health reads them. */
async function whatsappSends(db: Db, nowMs: number): Promise<{ refusedAt: string | null; sentAt: string | null }> {
  const since = new Date(nowMs - 3 * 24 * 60 * 60 * 1000).toISOString();
  const [refused, sent] = await Promise.all([
    db
      .from("whatsapp_logs")
      .select("created_at")
      .eq("direction", "outbound")
      .eq("status", "failed")
      .gte("created_at", since)
      .ilike("payload->>error", "%sufficient balance%")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from("whatsapp_logs")
      .select("created_at")
      .eq("direction", "outbound")
      .eq("status", "sent")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (refused.error) throw refused.error;
  if (sent.error) throw sent.error;
  return { refusedAt: refused.data?.created_at ?? null, sentAt: sent.data?.created_at ?? null };
}

function row(part: Part, judged: Judged): CheckRow {
  return { part, state: judged.state, fact: factLine(judged.detail, "en"), detail: judged.detail };
}

/** A check that threw: the part is unknown for this round, and the page says the check itself failed. */
async function guarded(part: Part, run: () => Promise<Judged>): Promise<CheckRow> {
  try {
    return row(part, await run());
  } catch (error) {
    console.error(`System status: the ${part} check failed:`, error);
    return row(part, { state: "unknown", detail: { code: "check_failed" } });
  }
}

/**
 * One round of checks, every part at once. A part switched off on purpose
 * is still read (the page shows what it would say) but recorded as off by
 * system_record_checks, which also sends the pushes.
 */
export async function runSystemChecks(db: Db, nowMs: number, fetcher: typeof fetch = fetch): Promise<CheckRow[]> {
  const read = await db.rpc("system_status_signals", { p_now: new Date(nowMs).toISOString() });
  if (read.error) throw read.error;
  const signals = signalsSchema.parse(read.data);
  const off = new Set(signals.parts_off);

  const slug = signals.demo_store_slug;
  const checkout = checkoutFault(db, slug, fetcher);
  // A rehearsal that could not run proves nothing, and the store part says so itself.
  const checkoutWorks = checkout.then((fault) => slug !== null && fault === null, () => false);

  return Promise.all([
    guarded("orders", async () => judgeOrders(signals.orders, nowMs, await checkoutWorks)),
    guarded("store", async () => judgeStore(...(await Promise.all([storeTries(slug, fetcher), checkout])))),
    guarded("prime", async () => judgePrime(signals.prime, nowMs)),
    guarded("hourly_jobs", async () => {
      const { jobs } = await checkHourlyJobs(db, nowMs);
      return judgeJobs(jobs.map((job) => ({ label: jobLabel(job.job) })));
    }),
    guarded("admin_lists", () => checkAdminLists(db)),
    guarded("receipts", async () => judgeReceipts(signals.receipts, nowMs)),
    guarded("phone_alerts", async () => judgePhone(signals.phone_alerts)),
    guarded("whatsapp", async () => {
      if (off.has("whatsapp")) return { state: "off", detail: { code: "off" } };
      const { refusedAt, sentAt } = await whatsappSends(db, nowMs);
      return judgeWhatsapp(refusedAt, sentAt);
    }),
  ]);
}

/** The list names the check calls, for the page's tooltip. */
export const CHECKED_LISTS = LISTS.map((list) => list.name);
