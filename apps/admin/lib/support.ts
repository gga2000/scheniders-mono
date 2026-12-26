import { answerLostWords } from "@/lib/answer-lost";
import { z } from "zod";
import { countLine } from "@/lib/load-failure";
import { lockReasonWords } from "@/lib/billing-lock-label";
import { staffRequestIdSchema } from "@/lib/staff-reason";
import type { ConsoleLang } from "@/lib/console-lang";
import { countAr, type ArabicCount } from "@/lib/format";
import { TRIAL_CALL_DAY } from "@/lib/trial-day";
import { SHOP_NAME_PATH, withShopName } from "@/lib/shop-columns";

/**
 * Merchant support cases as the staff console sees them. The tables
 * (`support_cases`, `support_messages`) are server-only; every read and write
 * goes through app/api/support with the service role.
 */

export const SUPPORT_REASONS = [
  "orders",
  "delivery",
  "wallet_billing",
  "products",
  "store_design",
  "whatsapp",
  "account_login",
  "bug",
  "how_to",
  "change_request",
  "other",
] as const;

export type SupportReason = (typeof SUPPORT_REASONS)[number];

export const SUPPORT_REASON_LABELS: Record<SupportReason, string> = {
  orders: "Orders",
  delivery: "Delivery",
  wallet_billing: "Wallet and billing",
  products: "Products",
  store_design: "Store design",
  whatsapp: "WhatsApp",
  account_login: "Account and login",
  bug: "Something is broken",
  how_to: "How do I do it",
  change_request: "Change request",
  other: "Other",
};

/** The same reasons in Arabic, for the pages that offer it. */
export const SUPPORT_REASON_LABELS_AR: Record<SupportReason, string> = {
  orders: "الطلبات",
  delivery: "التوصيل",
  wallet_billing: "المحفظة والفواتير",
  products: "المنتجات",
  store_design: "تصميم المتجر",
  whatsapp: "واتساب",
  account_login: "الحساب والدخول",
  bug: "شي خربان",
  how_to: "شلون أسوي",
  change_request: "طلب تغيير",
  other: "غيرها",
};

/** Why a merchant said the answer did not solve it (support_cases.no_reason). */
export const SUPPORT_NO_REASONS = ["still_broken", "unclear", "too_slow"] as const;
export type SupportNoReason = (typeof SUPPORT_NO_REASONS)[number];

export const SUPPORT_NO_REASON_LABELS: Record<SupportNoReason, string> = {
  still_broken: "Still not working",
  unclear: "The answer was unclear",
  too_slow: "We took too long",
};

export const SUPPORT_NO_REASON_LABELS_AR: Record<SupportNoReason, string> = {
  still_broken: "بعده ما يشتغل",
  unclear: "الجواب ما كان واضح",
  too_slow: "تأخرنا هواية",
};

export type SupportStatus = "waiting_us" | "waiting_merchant" | "solved";

export const SUPPORT_STATUS_LABELS: Record<SupportStatus, string> = {
  waiting_us: "Waiting on us",
  waiting_merchant: "Waiting on merchant",
  solved: "Solved",
};

export const SUPPORT_STATUS_LABELS_AR: Record<SupportStatus, string> = {
  waiting_us: "ينتظرنا",
  waiting_merchant: "ننتظر التاجر",
  solved: "انحلت",
};

/** The longest staff note, and the longest note that goes with a hand-over. */
export const NOTE_MAX_LENGTH = 2000;

export const CaseActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("reply"), body: z.string().trim().min(1).max(4000) }),
  z.object({ action: z.literal("solve"), reason: z.enum(SUPPORT_REASONS) }),
  z.object({ action: z.literal("assign") }),
  /** Staff have the conversation open: the merchant sees "Seen by <name>". */
  z.object({ action: z.literal("seen") }),
  z.object({ action: z.literal("note"), body: z.string().trim().min(1).max(NOTE_MAX_LENGTH) }),
  z.object({
    action: z.literal("hand_over"),
    toAdminId: z.string().uuid(),
    note: z.string().trim().max(NOTE_MAX_LENGTH).optional(),
  }),
]);

export type CaseAction = z.infer<typeof CaseActionSchema>;

/**
 * The id one send carries (a reply, a note, a call, a task outcome, a notice,
 * a first message), made in the browser per ask. Pressing again after a lost
 * answer sends the same id, and the database writes once: the merchant never
 * gets the same message twice (round 22, N8).
 */
export const SupportRequestIdSchema = z.object({ request_id: staffRequestIdSchema });

/** The steps that write something a retry would write twice. */
export function writesOnce(action: CaseAction): boolean {
  return action.action === "reply" || action.action === "note";
}

/**
 * What staff read when a send's answer was lost: the browser lost the
 * connection, a gateway answered with no words, or the route lost the
 * database's answer. It may have been done. Pressing again sends the same id,
 * so the same words are written once at most; changed words are a new send
 * (round 23).
 */
export const SUPPORT_SEND_UNSURE =
  "No answer came back, so this may have been done. Pressing again with the same words does it once at most.";

/**
 * Ending a notice whose answer was lost: pressing again could end a notice a
 * teammate posted since, so look first. The route and the console say the same.
 */
export const SUPPORT_NOTICE_END_UNSURE = answerLostWords("the notice bar");

/**
 * Opening a merchant view whose answer was lost: the link never arrived, so a
 * new press is the only way in; it ends the first look, and the merchant sees
 * both visits.
 */
export const SUPPORT_VIEW_UNSURE =
  "No answer came back, so a look may have opened. Pressing again opens a new one, and the merchant sees each visit.";

/**
 * Taking a shop whose answer was lost: a teammate may have taken it since, so
 * pressing again could take it from them. The shop card names who has it.
 */
export const SUPPORT_TAKE_SHOP_UNSURE = answerLostWords("who looks after the shop");

/** Ending a merchant view whose answer was lost: ending twice closes nothing more, so pressing again is safe. */
export const SUPPORT_VIEW_END_UNSURE =
  "No answer came back, so the view may have ended. Pressing End again is safe; it ends on its own after 30 minutes.";

/** The database's answer to an id it had already done: the first answer again, marked as a repeat. */
export function wasRepeat(data: unknown): boolean {
  return typeof data === "object" && data !== null && "repeat" in data && data.repeat === true;
}

/**
 * The `support_cases` columns (plus the shop) every list and detail read
 * selects. Read the rows with supportCaseFromRead.
 */
export const SUPPORT_CASE_COLUMNS =
  "id, tenant_id, opened_by_name, status, owner_admin_id, owner_name, reason, first_reply_at, waiting_since, solved_at, rating, reopened_count, last_message_at, last_message_preview, last_sender_kind, started_by, no_reason, created_at, " +
  `tenants(business_name, ${SHOP_NAME_PATH}, display_id, plan, status)`;

export interface SupportCaseShop {
  business_name: string;
  display_id: number | null;
  plan: string;
  status: string;
}

export interface SupportCaseRow {
  id: string;
  tenant_id: string;
  opened_by_name: string;
  status: SupportStatus;
  owner_admin_id: string | null;
  owner_name: string | null;
  reason: SupportReason | null;
  first_reply_at: string | null;
  waiting_since: string | null;
  solved_at: string | null;
  rating: "yes" | "no" | null;
  /** The latest reason the merchant gave for a No; it stays after a new solve. */
  no_reason: SupportNoReason | null;
  reopened_count: number;
  last_message_at: string;
  last_message_preview: string;
  last_sender_kind: "merchant" | "staff";
  /** merchant: they pressed Help. staff: we wrote first from Needs us. */
  started_by: "merchant" | "staff";
  created_at: string;
  tenants: SupportCaseShop | null;
}

/** A conversation as a read with SUPPORT_CASE_COLUMNS answers it: the shop carries its storefront name too. */
export type SupportCaseRead = Omit<SupportCaseRow, "tenants"> & {
  tenants: (SupportCaseShop & { identity_name?: string | null }) | null;
};

/** A conversation with its shop named as the shop's storefront names it (lib/shop-columns). */
export function supportCaseFromRead(row: SupportCaseRead): SupportCaseRow {
  return { ...row, tenants: row.tenants ? withShopName(row.tenants) : null };
}

/** A row of the inbox list. */
export interface SupportInboxRow extends SupportCaseRow {
  /**
   * When the merchant first asked for a change ("Need a change?" in the
   * merchant header) in this conversation, or null when they did not. We
   * promise it within CHANGE_REQUEST_HOURS.
   */
  change_requested_at: string | null;
}

/** "Need a change?" promises the change inside the app within 24 hours. */
export const CHANGE_REQUEST_HOURS = 24;

/** When a change request asked at `requestedAt` is due. */
export function changeRequestDueAt(requestedAt: string): string {
  return new Date(Date.parse(requestedAt) + CHANGE_REQUEST_HOURS * 3_600_000).toISOString();
}

/**
 * The change request countdown, short enough to sit beside a shop's name in
 * the inbox (round 23): whole hours ("23 h", "2 h late"), minutes only in the
 * last hour ("40 min", "15 min late").
 */
export function changeRequestClock(requestedAt: string, now: number, lang: ConsoleLang = "en"): { label: string; late: boolean } {
  const minutes = (Date.parse(changeRequestDueAt(requestedAt)) - now) / 60_000;
  const late = minutes <= 0;
  const left = Math.abs(minutes);
  // Whole units, rounded down both ways, as formatUntil counts: "1 h" is 1 to
  // 2 hours, so "1 h" left never means 59 minutes and "60 min" never shows.
  const [min, h] = lang === "ar" ? ["د", "س"] : ["min", "h"];
  const amount = left < 60 ? `${Math.max(1, Math.floor(left))} ${min}` : `${Math.floor(left / 60)} ${h}`;
  if (lang === "ar") return { label: late ? `متأخر ${amount}` : amount, late };
  return { label: late ? `${amount} late` : amount, late };
}

/** What the merchant was looking at when they wrote (apps/platform lib/support/context). */
export interface SupportMessageContext {
  /** Sent from "Need a change?" in the merchant header: a change or feature they want built. */
  kind?: "change_request";
  path?: string;
  orderNumber?: string;
  errorCode?: string;
  errorMessage?: string;
  sentryEventId?: string;
  language?: string;
  screen?: string;
  userAgent?: string;
  /** A picture of the merchant's screen: `<tenant_id>/<uuid>.jpg` in the private support-shots bucket. */
  screenshot?: string;
  /** A voice note: `<tenant_id>/<uuid>.<webm|m4a|ogg>` in the private support-voice bucket. */
  voice?: string;
}

export interface SupportMessageRow {
  id: string;
  case_id: string;
  sender_kind: "merchant" | "staff" | "system";
  sender_name: string | null;
  body: string;
  context: SupportMessageContext;
  created_at: string;
  /** A short-lived link to the picture of the screen, when the merchant sent one. */
  screenshot_url: string | null;
  /** A short-lived link to the voice note, when the merchant sent one. */
  voice_url: string | null;
}

/**
 * A line only staff see inside a conversation (`support_case_notes`): a note,
 * or a hand-over to a teammate with an optional note. The merchant's Help chat
 * never reads this table.
 */
export interface SupportCaseNote {
  id: string;
  kind: "note" | "handover";
  admin_name: string;
  body: string | null;
  to_name: string | null;
  created_at: string;
}

export const SUPPORT_CASE_NOTE_COLUMNS = "id, kind, admin_name, body, to_name, created_at";

/** A teammate a conversation can be handed to. */
export interface SupportTeammate {
  id: string;
  name: string;
  isMe: boolean;
}

/** One timeline for the conversation: messages and staff notes, oldest first. */
export type SupportTimelineItem =
  | { type: "message"; at: string; message: SupportMessageRow }
  | { type: "note"; at: string; note: SupportCaseNote };

export function supportTimeline(messages: SupportMessageRow[], notes: SupportCaseNote[]): SupportTimelineItem[] {
  const items: SupportTimelineItem[] = [
    ...messages.map((message): SupportTimelineItem => ({ type: "message", at: message.created_at, message })),
    ...notes.map((note): SupportTimelineItem => ({ type: "note", at: note.created_at, note })),
  ];
  // Stable: a message and a note at the same moment keep messages first.
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => Date.parse(a.item.at) - Date.parse(b.item.at) || a.index - b.index)
    .map(({ item }) => item);
}

export interface SupportShopCard {
  tenant: {
    id: string;
    business_name: string;
    display_id: number | null;
    plan: string;
    status: string;
    /** The pause, if any: a paused trial is still a trial (lib/effective-status). */
    restrictions: unknown;
    city: string | null;
    contact_phone: string | null;
    trial_ends_at: string | null;
    created_at: string;
    /** The demo store renews at no charge whatever its switch says (B13). */
    is_demo: boolean;
  };
  walletBalanceIqd: number | null;
  /** The shop's one subscription, to say whether its month renews (round 21, data new 2). */
  subscription: { status: string; plan: string; auto_renew: boolean; current_period_end: string | null } | null;
  ordersLast7Days: number;
  ordersTotal: number;
  teamSize: number;
  pinnedNotes: { id: string; content: string; created_at: string }[];
  earlierCases: { id: string; status: SupportStatus; reason: SupportReason | null; created_at: string }[];
  /** The shop's named support person; null until the 5-minute job gives one. */
  owner: { name: string; isMe: boolean } | null;
  /** The last calls on this shop, newest first. */
  calls: SupportCall[];
}

export interface SupportCasesResponse {
  cases: SupportInboxRow[];
  waitingOnUs: number;
}

const MERCHANTS_AR: ArabicCount = { one: "تاجر", two: "تاجرين", few: "تجار" };

/** The Support header line. "No merchant is waiting" over a failed read would send staff away from a full inbox. */
export function waitingOnUsLine(read: { count: number | undefined; isError: boolean }, lang: ConsoleLang = "en"): string {
  if (lang === "ar") {
    return countLine(read, {
      loading: "دا نحمّل...",
      failed: "ما كدرنا نشوف منو ينتظرنا",
      counted: (n) => (n === 0 ? "ماكو تاجر ينتظرنا." : n === 1 ? "تاجر واحد ينتظرنا" : `${countAr(n, MERCHANTS_AR)} ينتظرونا`),
    });
  }
  return countLine(read, {
    loading: "Loading...",
    failed: "Could not check who is waiting on us",
    counted: (n) => (n === 0 ? "No merchant is waiting on us." : `${n} merchant${n === 1 ? "" : "s"} waiting on us`),
  });
}

export interface SupportCaseDetailResponse {
  case: SupportCaseRow;
  messages: SupportMessageRow[];
  notes: SupportCaseNote[];
  shop: SupportShopCard;
}

/**
 * The refusals the support SQL functions raise (P0001 with a stable message),
 * mapped to the status and wording the console shows.
 */
const REFUSALS: Record<string, { status: number; error: string }> = {
  support_empty_message: { status: 400, error: "Write a message first." },
  support_case_not_found: { status: 404, error: "This conversation no longer exists." },
  support_case_solved: { status: 409, error: "This conversation is already solved." },
  support_shop_not_found: { status: 404, error: "This shop no longer exists." },
  support_shop_has_nobody: { status: 409, error: "This shop has no active member to write to." },
  support_task_not_found: { status: 404, error: "This task no longer exists." },
  support_task_already_done: { status: 409, error: "Someone already finished this task." },
  support_bad_outcome: { status: 400, error: "Pick done, no answer or later." },
  support_notice_bad_body: { status: 400, error: "A notice needs a text of up to 300 letters." },
  support_notice_bad_hours: { status: 400, error: "A notice runs for 1 to 72 hours." },
  support_note_bad_body: { status: 400, error: "A note needs a text of up to 2,000 letters." },
  support_handover_bad_target: { status: 400, error: "Pick a teammate who answers support." },
  support_empty_name: { status: 400, error: "Your console name is empty. Set a name first." },
  support_handover_same_owner: { status: 409, error: "This teammate already owns the conversation." },
};

export function supportRefusal(error: { code?: string; message?: string } | null):
  | { status: number; error: string }
  | null {
  if (!error || error.code !== "P0001" || !error.message) return null;
  return REFUSALS[error.message] ?? null;
}

/** Open cases: the merchant waiting longest first, then the ones waiting on the merchant. */
export function sortInbox<T extends SupportCaseRow>(cases: T[]): T[] {
  const rank = (c: SupportCaseRow) => (c.status === "waiting_us" ? 0 : c.status === "waiting_merchant" ? 1 : 2);
  return [...cases].sort((a, b) => {
    const byStatus = rank(a) - rank(b);
    if (byStatus !== 0) return byStatus;
    if (a.status === "waiting_us" && a.waiting_since && b.waiting_since) {
      return a.waiting_since.localeCompare(b.waiting_since);
    }
    return b.last_message_at.localeCompare(a.last_message_at);
  });
}

/** "4 min", "2 h 10 min", "3 d" — how long since `since`, for the wait clock. */
export function formatWait(since: string, now: number, lang: ConsoleLang = "en"): string {
  const [nowWord, min, h, d] = lang === "ar" ? ["هسه", "د", "س", "ي"] : ["now", "min", "h", "d"];
  const minutes = Math.max(0, Math.floor((now - new Date(since).getTime()) / 60_000));
  if (minutes < 1) return nowWord;
  if (minutes < 60) return `${minutes} ${min}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const rest = minutes % 60;
    return rest === 0 ? `${hours} ${h}` : `${hours} ${h} ${rest} ${min}`;
  }
  return `${Math.floor(hours / 24)} ${d}`;
}

/**
 * A browser push subscription, as `PushSubscription.toJSON()` sends it. The
 * endpoint must be https: push services only issue https endpoints, and the
 * table refuses anything else.
 */
export const StaffPushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(2000).startsWith("https://"),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
});

export const StaffPushRemoveSchema = z.object({
  endpoint: z.string().url().max(2000),
});

export const SUPPORT_SHOT_BUCKET = "support-shots";
export const SUPPORT_VOICE_BUCKET = "support-voice";

/** The files of one kind this conversation's merchant sent: only paths inside their own shop's folder. */
export function filePaths(
  messages: Pick<SupportMessageRow, "context">[],
  tenantId: string,
  kind: "screenshot" | "voice",
): string[] {
  return messages.flatMap((m) => {
    const path = m.context[kind];
    return typeof path === "string" && path.startsWith(`${tenantId}/`) ? [path] : [];
  });
}

/** A ready answer the team keeps in `support_saved_replies`. */
export interface SupportSavedReply {
  id: string;
  title: string;
  body: string;
  position: number;
  updated_at: string;
}

export const SUPPORT_SAVED_REPLY_COLUMNS = "id, title, body, position, updated_at";

export const SavedReplySchema = z.object({
  title: z.string().trim().min(1).max(40),
  body: z.string().trim().min(1).max(2000),
  position: z.number().int().min(0).max(100_000).optional(),
});

export type SavedReplyInput = z.infer<typeof SavedReplySchema>;

/** What a saved reply can fill in from the conversation. */
export interface SavedReplyFill {
  name?: string | null;
  shop?: string | null;
  order?: string | null;
}

/**
 * Fills {name}, {shop} and {order}. A value the conversation does not have is
 * left as written, so staff see the gap and fill it before sending.
 */
export function fillSavedReply(body: string, fill: SavedReplyFill): string {
  const firstName = fill.name?.trim().split(/\s+/)[0] ?? "";
  const values: Record<string, string> = {
    name: firstName,
    shop: fill.shop?.trim() ?? "",
    order: fill.order?.trim() ? `#${fill.order.trim().replace(/^#/, "")}` : "",
  };
  return body.replace(/\{(name|shop|order)\}/g, (token, key: string) => values[key] || token);
}

/** The order the merchant had open most recently in this conversation. */
export function latestOrderNumber(messages: SupportMessageRow[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const order = messages[i].sender_kind === "merchant" ? messages[i].context.orderNumber : undefined;
    if (order) return order;
  }
  return null;
}

/** The windows the scoreboard offers. */
export const SCOREBOARD_DAYS = [7, 30] as const;
export type ScoreboardDays = (typeof SCOREBOARD_DAYS)[number];

const count = z.number().int().min(0);
const seconds = z.number().min(0).nullable();

/** What `support_scoreboard(p_days)` answers. Demo store left out in SQL. */
export const SupportScoreboardSchema = z.object({
  days: z.number().int(),
  opened: count,
  answered: count,
  /** Conversations we started from Needs us; not in opened or reply times. */
  reached_out: count,
  first_reply_median_s: seconds,
  first_reply_p90_s: seconds,
  answered_within_5m: count,
  solved: count,
  solve_median_s: seconds,
  rated_yes: count,
  rated_no: count,
  reopened: count,
  reasons: z.array(z.object({ reason: z.enum(SUPPORT_REASONS), count })),
  no_reasons: z.array(z.object({ reason: z.enum(SUPPORT_NO_REASONS), count })),
  by_staff: z.array(z.object({ name: z.string(), solved: count, rated_yes: count, rated_no: count })),
  waiting_now: count,
  oldest_wait_s: seconds,
});

export type SupportScoreboard = z.infer<typeof SupportScoreboardSchema>;

/** "45s", "12 min", "3 h 5 min", "2 d 4 h"; a dash when there is nothing to measure. */
export function formatDuration(totalSeconds: number | null, lang: ConsoleLang = "en"): string {
  if (totalSeconds === null) return "–";
  // Arabic keeps Western digits with short unit letters: "12 د", "3 س 5 د", "2 ي 4 س".
  const [sec, min, h, d] = lang === "ar" ? ["ث", "د", "س", "ي"] : ["s", "min", "h", "d"];
  const s = Math.round(totalSeconds);
  if (s < 60) return lang === "ar" ? `${s} ${sec}` : `${s}${sec}`;
  const minutes = Math.round(s / 60);
  if (minutes < 60) return `${minutes} ${min}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 === 0 ? `${hours} ${h}` : `${hours} ${h} ${minutes % 60} ${min}`;
  const days = Math.floor(hours / 24);
  return hours % 24 === 0 ? `${days} ${d}` : `${days} ${d} ${hours % 24} ${h}`;
}

/** A share as a whole percent, or null when there is nothing to divide. */
export function percentOf(part: number, whole: number): number | null {
  return whole === 0 ? null : Math.round((part / whole) * 100);
}

/**
 * "Needs us": shops with something wrong right now, from
 * `support_shops_needing_us()`. The lines are set in the database migration
 * 20261116104616_support_reach_out.sql.
 */
export const SHOP_PROBLEMS = [
  "store_paused",
  "billing_locked",
  "wallet_empty",
  "whatsapp_paused",
  "prime_error",
  "waseet_failing",
  "orders_stopped",
  "trial_ending",
] as const;

export type ShopProblemCode = (typeof SHOP_PROBLEMS)[number];

export const SHOP_PROBLEM_LABELS: Record<ShopProblemCode, string> = {
  store_paused: "Store paused",
  billing_locked: "Locked for billing",
  wallet_empty: "Wallet empty",
  whatsapp_paused: "WhatsApp paused",
  prime_error: "Prime link failing",
  waseet_failing: "Al-Waseet failing",
  orders_stopped: "Orders stopped",
  trial_ending: "Trial ends soon",
};

export const SHOP_PROBLEM_LABELS_AR: Record<ShopProblemCode, string> = {
  store_paused: "المتجر متوقف مؤقتاً",
  billing_locked: "مقفول: الشهر ما مدفوع",
  wallet_empty: "المحفظة فارغة",
  whatsapp_paused: "واتساب واكف",
  prime_error: "ربط برايم ما يشتغل",
  waseet_failing: "ربط الوسيط ما يشتغل",
  orders_stopped: "الطلبات وكفت",
  trial_ending: "التجربة تخلص قريب",
};

/**
 * The first lines staff can send, in the merchant's Arabic; they edit before
 * sending. Only staff pause a store (super admin, on the shop page), and a
 * pause may leave new orders on, so the store_paused line says we paused it
 * and nothing about orders (words agreed with support, 17 Nov).
 */
export const SHOP_PROBLEM_OPENERS: Record<ShopProblemCode, string> = {
  store_paused: "هلا، متجرك موقوف مؤقتاً من طرفنا. خلّينا نحجي عنه ونشوف شنو نحتاج حتى نرفع الإيقاف.",
  billing_locked: "هلا، لاحظنا أن متجرك مقفل بسبب الاشتراك. إذا تحتاج مساعدة بالدفع أو عندك سؤال، احنا هنا.",
  wallet_empty: "هلا، رصيد محفظتك خلص، فالطلبات الجديدة راح تتوقف. تحب نساعدك بالتعبئة؟",
  whatsapp_paused: "هلا، رسائل الواتساب لزبائنك متوقفة لأن أغلبها ما وصل. خلي نرتبها سوا حتى ترجع توصل.",
  prime_error: "هلا، الربط مع برايم فشل بآخر محاولة. نكدر نساعدك نرجعه يشتغل.",
  waseet_failing: "هلا، إرسال الطلبات للوسيط يفشل من اليوم. خلي نشوف المشكلة سوا.",
  orders_stopped: "هلا، لاحظنا ما وصلتك طلبات من يومين. كلشي تمام؟ إذا تحتاج مساعدة بالمتجر أو الإعلانات احنا هنا.",
  trial_ending: "هلا، تجربتك المجانية تخلص قريباً. إذا عندك أي سؤال قبل الاشتراك، احنا هنا.",
};

const problemCode = z.enum(SHOP_PROBLEMS);

export const NeedsUsShopSchema = z.object({
  tenant_id: z.string().uuid(),
  business_name: z.string(),
  display_id: z.number().int().nullable(),
  status: z.string(),
  problems: z
    .array(z.object({ code: problemCode, since: z.string().nullable(), detail: z.string().nullable() }))
    .min(1),
  owner_name: z.string().nullable(),
  open_case: z.object({ id: z.string().uuid(), status: z.enum(["waiting_us", "waiting_merchant"]) }).nullable(),
  last_contact_at: z.string().nullable(),
});

export const NeedsUsSchema = z.array(NeedsUsShopSchema);

export type NeedsUsShop = z.infer<typeof NeedsUsShopSchema>;

export const StartConversationSchema = z.object({
  tenantId: z.string().uuid(),
  body: z.string().trim().min(1).max(4000),
});

export type StartConversation = z.infer<typeof StartConversationSchema>;

/** Why WhatsApp sending is paused, in the WhatsApp page's words. */
const WHATSAPP_PAUSE_WORDS: ReadonlyMap<string, string> = new Map([
  ["failures", "failures"],
  ["staff", "by staff"],
]);

/** What a problem's detail means in words, when there is one worth showing. */
export function problemDetail(code: ShopProblemCode, detail: string | null, lang: ConsoleLang = "en"): string | null {
  if (detail === null || detail.trim() === "") return null;
  if (lang === "ar") {
    switch (code) {
      case "waseet_failing":
        return `${detail} فشلت خلال 24 ساعة`;
      case "orders_stopped":
        return `ماكو خلال 48 ساعة، ${detail} بالأسبوعين اللي قبل`;
      case "wallet_empty":
        return `${Number(detail).toLocaleString("en-US")} IQD`;
      case "billing_locked":
        return lockReasonWords(detail, "ar");
      case "whatsapp_paused":
        return detail === "failures" ? "فشل" : detail === "staff" ? "من الموظفين" : detail;
      default:
        return detail;
    }
  }
  switch (code) {
    case "waseet_failing":
      return `${detail} failed in 24 h`;
    case "orders_stopped":
      return `none in 48 h, ${detail} in the 2 weeks before`;
    case "wallet_empty":
      return `${Number(detail).toLocaleString("en-US")} IQD`;
    case "billing_locked":
      return lockReasonWords(detail);
    case "whatsapp_paused":
      return WHATSAPP_PAUSE_WORDS.get(detail) ?? detail;
    default:
      return detail;
  }
}

type ShopProblem = NeedsUsShop["problems"][number];

/** The problem to open with: the first by SHOP_PROBLEMS order (the store being down comes before a trial ending). */
export function leadProblem(problems: NeedsUsShop["problems"]): ShopProblem {
  return [...problems].sort((a, b) => SHOP_PROBLEMS.indexOf(a.code) - SHOP_PROBLEMS.indexOf(b.code))[0];
}

/** Said when staff paused a shop's WhatsApp: its messages did not fail. */
const WHATSAPP_PAUSED_BY_STAFF = "هلا، رسائل الواتساب لزبائنك متوقفة حالياً من طرفنا. خلّينا نحجي حتى نرجّعها.";

/**
 * The first line staff can send about a problem. A WhatsApp pause staff made
 * (detail "staff") has its own line; the usual one says most messages failed.
 */
export function problemOpener(problem: Pick<ShopProblem, "code" | "detail">): string {
  if (problem.code === "whatsapp_paused" && problem.detail === "staff") return WHATSAPP_PAUSED_BY_STAFF;
  return SHOP_PROBLEM_OPENERS[problem.code];
}

/** "3 h ago", "2 d ago"; "just now" under a minute. */
export function formatAgo(at: string, now: number, lang: ConsoleLang = "en"): string {
  const seconds = Math.max(0, (now - Date.parse(at)) / 1000);
  if (lang === "ar") return seconds < 60 ? "هسه" : `قبل ${formatDuration(seconds, "ar")}`;
  return seconds < 60 ? "just now" : `${formatDuration(seconds)} ago`;
}

/**
 * The first-week plan of a new shop (support_tasks), owned by the shop's
 * support person. Migration 20261116110606_support_account_owners.sql. The day
 * numbers are the Trials page's (lib/trial-day): Day 1 is the day it signed up.
 */
export const SUPPORT_TASK_KINDS = ["welcome_call", "store_check", "first_order", "trial_end", "call_back", "staff_call_back"] as const;
export type SupportTaskKind = (typeof SUPPORT_TASK_KINDS)[number];

export const SUPPORT_TASK_LABELS: Record<SupportTaskKind, { title: string; hint: string }> = {
  welcome_call: { title: "Welcome call", hint: `Day ${TRIAL_CALL_DAY.welcome_call}. Say hello, give your name, ask what they sell.` },
  store_check: { title: "Store check", hint: `Day ${TRIAL_CALL_DAY.store_check}. Run Check this shop and fix what is red with them.` },
  first_order: { title: "First order", hint: `Day ${TRIAL_CALL_DAY.first_order}. Did an order come in? If not, help them get one.` },
  trial_end: { title: "Before the trial ends", hint: "A day before. Answer questions about the plans." },
  call_back: { title: "Call back", hint: "The merchant asked for a call from the Help chat. Call the number below." },
  staff_call_back: {
    title: "Promised call",
    hint: "A teammate told the owner we would call back now. Their note is on the shop's timeline.",
  },
};

export const SUPPORT_TASK_LABELS_AR: Record<SupportTaskKind, { title: string; hint: string }> = {
  welcome_call: { title: "اتصال ترحيب", hint: `اليوم ${TRIAL_CALL_DAY.welcome_call}. سلّم عليه، كله اسمك، واسأله شنو يبيع.` },
  store_check: { title: "فحص المتجر", hint: `اليوم ${TRIAL_CALL_DAY.store_check}. شغّل افحص هذا المتجر وصلّح وياه اللي أحمر.` },
  first_order: { title: "أول طلب", hint: `اليوم ${TRIAL_CALL_DAY.first_order}. إجاه طلب؟ إذا لا، ساعده يجيب واحد.` },
  trial_end: { title: "قبل لا تخلص التجربة", hint: "قبلها بيوم. جاوب أسئلته عن الباقات." },
  call_back: { title: "رد اتصال", hint: "التاجر طلب اتصال من محادثة المساعدة. اتصل على الرقم اللي جوه." },
  staff_call_back: { title: "اتصال وعدنا بيه", hint: "زميلك كال لصاحب المتجر راح نتصل بيك. ملاحظته على سجل المتجر." },
};

/** A call-back the merchant asked for from the setup wizard: «تريد نساعدك بالإعداد؟» (Fermi B11). */
export const SETUP_HELP_LABEL = {
  title: "Setup help",
  hint: "A new shop asked for free help setting up. Call, then set up the store with them.",
};

export const SETUP_HELP_LABEL_AR = {
  title: "مساعدة بالإعداد",
  hint: "متجر جديد طلب مساعدة مجانية بالإعداد. اتصل، وبعدين رتّب المتجر وياه.",
};

/** Why a shop turned its own renewal off (set_shop_renewal, 20261224190000), as staff read it before they call. */
export const RENEWAL_REASONS = {
  renewal_no_orders: { en: "no orders came", ar: "ما إجته طلبات" },
  renewal_price: { en: "the price", ar: "السعر" },
  renewal_too_hard: { en: "too hard to use", ar: "صعب عليه" },
  renewal_closing: { en: "closing the shop", ar: "راح يسد المتجر" },
  renewal_other: { en: "another reason", ar: "سبب ثاني" },
  renewal_unsaid: { en: "did not say", ar: "ما كال ليش" },
} as const;
type RenewalTopic = keyof typeof RENEWAL_REASONS;
export const TASK_TOPICS = ["setup", "renewal_no_orders", "renewal_price", "renewal_too_hard", "renewal_closing", "renewal_other", "renewal_unsaid"] as const;
const isRenewalTopic = (topic: string | null): topic is RenewalTopic => topic !== null && topic in RENEWAL_REASONS;

/** The shop's reason on a stopped-renewal call; null on any other call. */
export function renewalReason(topic: string | null, lang: ConsoleLang = "en"): string | null {
  return isRenewalTopic(topic) ? RENEWAL_REASONS[topic][lang] : null;
}

/** "Turned renewal off: the price": the shop and its reason on one line. */
export function stoppedRenewalWords(topic: string, lang: ConsoleLang = "en"): string {
  const why = renewalReason(topic, lang);
  const what = lang === "ar" ? "طفّى التجديد" : "Turned renewal off";
  return why ? `${what}: ${why}` : what;
}

function renewalLabel(topic: RenewalTopic, lang: ConsoleLang): { title: string; hint: string } {
  const why = RENEWAL_REASONS[topic][lang];
  return lang === "ar"
    ? { title: "طفّى التجديد", hint: `المتجر طفّى التجديد الشهري. السبب: ${why}. اتصل اليوم، بعده بيك مجال ترجعه.` }
    : { title: "Turned renewal off", hint: `The shop turned its monthly renewal off. Why: ${why}. Call today, you can still keep it.` };
}

/** What a task is: a setup-help call and a stopped renewal each read as their own kind. */
export function taskLabel(task: { kind: SupportTaskKind; topic: string | null }, lang: ConsoleLang = "en"): { title: string; hint: string } {
  if (isRenewalTopic(task.topic)) return renewalLabel(task.topic, lang);
  if (lang === "ar") return task.topic === "setup" ? SETUP_HELP_LABEL_AR : SUPPORT_TASK_LABELS_AR[task.kind];
  return task.topic === "setup" ? SETUP_HELP_LABEL : SUPPORT_TASK_LABELS[task.kind];
}

export const CALL_OUTCOMES = ["done", "no_answer", "later"] as const;
export type CallOutcome = (typeof CALL_OUTCOMES)[number];

export const CALL_OUTCOME_LABELS: Record<CallOutcome, string> = {
  done: "Answered",
  no_answer: "No answer",
  later: "Call later",
};

/** The same outcomes in Arabic, for the pages that offer it. */
export const CALL_OUTCOME_LABELS_AR: Record<CallOutcome, string> = {
  done: "رد",
  no_answer: "ما رد",
  later: "نتصل بعدين",
};

export interface SupportCall {
  admin_name: string;
  outcome: CallOutcome;
  note: string;
  created_at: string;
}

const callSchema = z.object({
  admin_name: z.string(),
  outcome: z.enum(CALL_OUTCOMES),
  note: z.string(),
  created_at: z.string(),
});

export const SupportTaskSchema = z.object({
  id: z.string().uuid(),
  kind: z.enum(SUPPORT_TASK_KINDS),
  /** Only on call-backs: "setup" when asked from the setup wizard, or why the shop turned renewal off. */
  topic: z.enum(TASK_TOPICS).nullable(),
  due_at: z.string(),
  attempts: z.number().int().min(0),
  /** Only on call-backs: the number the merchant left, 07XXXXXXXXX. */
  phone: z.string().nullable(),
  /** Only on call-backs: who asked. */
  requested_by: z.string().nullable(),
  tenant_id: z.string().uuid(),
  business_name: z.string(),
  display_id: z.number().int().nullable(),
  trial_ends_at: z.string().nullable(),
  shop_status: z.string(),
  orders: z.number().int().min(0),
  owner_id: z.string().uuid().nullable(),
  owner_name: z.string().nullable(),
  calls: z.array(callSchema),
});

export const SupportTasksSchema = z.array(SupportTaskSchema);
export type SupportTask = z.infer<typeof SupportTaskSchema>;

export const TaskLogSchema = z.object({
  taskId: z.string().uuid(),
  outcome: z.enum(CALL_OUTCOMES),
  note: z.string().trim().max(500).default(""),
});

export type TaskLogInput = z.input<typeof TaskLogSchema>;

/** A call on a shop with no task (e.g. a trial about to end). */
export const ShopCallSchema = z.object({
  tenantId: z.string().uuid(),
  outcome: z.enum(CALL_OUTCOMES),
  note: z.string().trim().max(500).default(""),
});

export type ShopCallInput = z.input<typeof ShopCallSchema>;

/** What support_log_shop_call() answers. */
export const ShopCallLoggedSchema = z.object({
  call_id: z.string().uuid(),
  tenant_id: z.string().uuid(),
  outcome: z.enum(CALL_OUTCOMES),
  created_at: z.string(),
});

export const TakeShopSchema = z.object({ tenantId: z.string().uuid() });

/**
 * A merchant waiting for a call comes first, whoever's shop it is; then my
 * tasks, then the rest, each by when it was due.
 */
export function sortTasks(tasks: SupportTask[], adminId: string | null): SupportTask[] {
  return [...tasks].sort((a, b) => {
    const asked = Number(b.kind === "call_back") - Number(a.kind === "call_back");
    if (asked !== 0) return asked;
    const mine = Number(b.owner_id === adminId) - Number(a.owner_id === adminId);
    return mine !== 0 ? mine : Date.parse(a.due_at) - Date.parse(b.due_at);
  });
}

/** 07XXXXXXXXX as "0770 123 4567" and a tel: link with the country code. */
export function callBackNumber(phone: string): { label: string; href: string } {
  return { label: `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}`, href: `tel:+964${phone.slice(1)}` };
}

/** "Late by 2 h", "Due in 40 min" or "Due now", for a task's due time. */
export function formatDue(dueAt: string, now: number, lang: ConsoleLang = "en"): string {
  const seconds = (Date.parse(dueAt) - now) / 1000;
  if (lang === "ar") {
    if (Math.abs(seconds) < 60) return "وقته هسه";
    return seconds < 0 ? `متأخر ${formatDuration(-seconds, "ar")}` : `بعد ${formatDuration(seconds, "ar")}`;
  }
  if (Math.abs(seconds) < 60) return "Due now";
  return seconds < 0 ? `Late by ${formatDuration(-seconds)}` : `Due in ${formatDuration(seconds)}`;
}

/**
 * A notice at the top of every merchant's Help chat ("Prime is slow today").
 * One is live at a time; posting a new one ends the old one.
 */
export const NoticeSchema = z.object({
  id: z.string().uuid(),
  body: z.string(),
  created_by_name: z.string(),
  created_at: z.string(),
  ends_at: z.string(),
});

export type SupportNotice = z.infer<typeof NoticeSchema>;

export const SUPPORT_NOTICE_COLUMNS = "id, body, created_by_name, created_at, ends_at";

/** How long a notice can run, as staff pick it. */
export const NOTICE_DURATIONS = [
  { hours: 2, label: "2 hours", labelAr: "ساعتين" },
  { hours: 6, label: "6 hours", labelAr: "6 ساعات" },
  { hours: 24, label: "1 day", labelAr: "يوم" },
  { hours: 72, label: "3 days", labelAr: "3 أيام" },
] as const;

export const NoticePostSchema = z.object({
  body: z.string().trim().min(1).max(300),
  hours: z.number().int().min(1).max(72),
});

export type NoticePostInput = z.infer<typeof NoticePostSchema>;
