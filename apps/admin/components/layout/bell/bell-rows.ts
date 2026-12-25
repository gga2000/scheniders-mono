import {
  AlertTriangle,
  CalendarX,
  FileText,
  Flag,
  Headset,
  Link2,
  MessageCircleOff,
  MessageCircleWarning,
  MessageSquareText,
  PauseCircle,
  Phone,
  Scale,
  ScanText,
  TimerOff,
  type LucideIcon,
} from "lucide-react";
import type { Tone } from "@/components/shared/kit";
import type { BillingCheck } from "@/components/shared/billing-check-alert";
import { jobLine, type HourlyJobsCheck } from "@/components/shared/hourly-jobs-alert";
import { primeWaitsOn, type PrimeLinkRequest } from "@/components/shared/prime-link-requests-section";
import type { WhatsAppHealth } from "@/components/shared/whatsapp-health-alert";
import type { ConsoleLang } from "@/lib/console-lang";
import { CALLS_AR, countAr, formatCount, formatDayTime, SHOPS_AR, type ArabicCount } from "@/lib/format";
import { MONEY_PROBLEM_WORDS, MONEY_PROBLEM_WORDS_AR, moneyFaults, moneyFaultsByKind } from "@/lib/money-check";
import type { MyWork } from "@/lib/my-work";
import { lastedWords } from "@/lib/system-status-board";
import type { TopupQueueItem } from "@/lib/topup-queue";
import type { AdminAction } from "@/types/admin";

/*
 * What waits, as the bell's first tab lists it: one row for each kind of work,
 * made from what the bell, the menu's badges and My work read. A row is
 * `mine` when this login may act on it; only those are counted in the red
 * number. The others (a job only a super admin can fix) are told in the
 * second tab, so nobody loses a fact and nobody is counted for another's work.
 */

export interface BellFacts {
  receipts?: ReadonlyArray<Pick<TopupQueueItem, "tenant_id" | "business_name" | "created_at" | "billing">>;
  /** Support chats waiting on us, as the menu's badge counts them. */
  chats?: number;
  work?: Pick<MyWork, "calls" | "tasks" | "receipts">;
  prime?: readonly PrimeLinkRequest[];
  whatsapp?: WhatsAppHealth;
  billing?: BillingCheck;
  hourly?: HourlyJobsCheck;
}

export type BellSource = keyof BellFacts;

export interface BellRow {
  key: string;
  source: BellSource;
  icon: LucideIcon;
  tone: Tone;
  title: string;
  /** Short facts on one line under the title, cut with "…" when they do not fit. */
  facts?: string[];
  /** Whole sentences under the title: what an alarm says is never cut. */
  notes?: string[];
  /** How much it adds to the red number: each piece of work, and one for an alarm. */
  count: number;
  mine: boolean;
  /** Where Open leads. */
  href?: string;
  /** What Show unfolds under the row, when the place to act is the bell itself. */
  unfolds?: { kind: "prime"; requests: PrimeLinkRequest[] } | { kind: "billing"; check: BillingCheck };
}

const RECEIPTS_AR: ArabicCount = { one: "وصل", two: "وصلين", few: "وصولات" };
const CHATS_AR: ArabicCount = { one: "محادثة", two: "محادثتين", few: "محادثات" };
const TASKS_AR: ArabicCount = { one: "شغلة", two: "شغلتين", few: "شغلات" };
const LINKS_AR: ArabicCount = { one: "طلب ربط", two: "طلبين ربط", few: "طلبات ربط" };
const MESSAGES_AR: ArabicCount = { one: "رسالة واتساب مخصصة", two: "رسالتين واتساب مخصصة", few: "رسائل واتساب مخصصة" };
const JOBS_AR: ArabicCount = { one: "شغلة مجدولة", two: "شغلتين مجدولة", few: "شغلات مجدولة" };

const shopName = (row: { business_name: string | null; tenant_id: string }) => row.business_name ?? row.tenant_id.slice(0, 8);

/** Up to two names, then how many more: "ساعات دجلة", "Kawkab", "+3". */
function names(rows: ReadonlyArray<string>): string[] {
  return rows.length > 2 ? [...rows.slice(0, 2), `+${rows.length - 2}`] : [...rows];
}

export function bellRows(facts: BellFacts, { can, lang, now }: { can: (action: AdminAction) => boolean; lang: ConsoleLang; now: Date }): BellRow[] {
  const ar = lang === "ar";
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const many = (n: number, one: string, several: string) => `${formatCount(n)} ${n === 1 ? one : several}`;
  const since = (at: string) => lastedWords(Date.parse(at), now.getTime(), lang);
  const rows: BellRow[] = [];

  const receipts = facts.receipts ?? [];
  if (receipts.length > 0) {
    const oldest = receipts.reduce((a, b) => (Date.parse(b.created_at) < Date.parse(a.created_at) ? b : a));
    const locked = receipts.filter((r) => r.billing?.locked).length;
    rows.push({
      key: "receipts",
      source: "receipts",
      icon: FileText,
      tone: "amber",
      title: t(many(receipts.length, "receipt to check", "receipts to check"), `${countAr(receipts.length, RECEIPTS_AR)} للفحص`),
      facts: [
        receipts.length === 1 ? t(`waiting ${since(oldest.created_at)}`, `ينتظر من ${since(oldest.created_at)}`) : t(`oldest ${since(oldest.created_at)}`, `أقدمها من ${since(oldest.created_at)}`),
        // A locked shop matters more than the oldest one's name, and both do not fit.
        locked > 0 ? t(many(locked, "shop locked", "shops locked"), locked === 1 ? "متجر مقفول" : `${countAr(locked, SHOPS_AR)} مقفولة`) : shopName(oldest),
      ],
      count: receipts.length,
      mine: can("check_payments"),
      href: "/payments?tab=receipts",
    });
  }

  // Added by the receipt reader: the shop has its money, and a person still looks at the photo.
  const again = facts.work?.receipts.again ?? 0;
  if (again > 0) {
    rows.push({
      key: "second-looks",
      source: "work",
      icon: ScanText,
      tone: "blue",
      title: t(
        again === 1 ? "1 receipt added by itself" : `${formatCount(again)} receipts added by themselves`,
        again === 1 ? "وصل انضاف وحده" : again === 2 ? "وصلين انضافوا وحدهم" : `${countAr(again, RECEIPTS_AR)} انضافت وحدها`,
      ),
      facts: [t("Look at the photo once more", "شوف الصورة مرة ثانية")],
      count: again,
      mine: can("check_payments"),
      href: "/payments?tab=receipts",
    });
  }

  const chats = facts.chats ?? 0;
  if (chats > 0) {
    rows.push({
      key: "chats",
      source: "chats",
      icon: Headset,
      tone: "blue",
      title: t(many(chats, "support chat waiting", "support chats waiting"), `${countAr(chats, CHATS_AR)} دعم تنتظر رد`),
      facts: [t("Opens on the one that waited longest", "تفتح على اللي منتظرة أكثر شي")],
      count: chats,
      mine: can("handle_support"),
      // Support opens the conversation that has waited longest by itself.
      href: "/support",
    });
  }

  const late = facts.work?.calls.late ?? 0;
  if (facts.work && late > 0) {
    const first = facts.work.calls.items.find((call) => call.late);
    rows.push({
      key: "calls",
      source: "work",
      icon: Phone,
      tone: "red",
      title: t(many(late, "late call", "late calls"), late === 1 ? "اتصال متأخر" : `${countAr(late, CALLS_AR)} متأخرة`),
      facts: first && [t(`late ${since(first.due_at)}`, `متأخر ${since(first.due_at)}`), first.business_name],
      count: late,
      mine: true,
      href: "/my-work",
    });
  }

  const tasks = facts.work?.tasks.open ?? [];
  if (tasks.length > 0) {
    const lateTasks = tasks.filter((task) => task.late).length;
    rows.push({
      key: "tasks",
      source: "work",
      icon: Flag,
      tone: lateTasks > 0 ? "red" : "amber",
      title: t(many(tasks.length, "task for you", "tasks for you"), `${countAr(tasks.length, TASKS_AR)} إلك`),
      facts: [...(lateTasks > 0 ? [t(`${lateTasks} late`, lateTasks === 1 ? "وحدة متأخرة" : `${lateTasks} متأخرة`)] : []), tasks[0].title],
      count: tasks.length,
      mine: true,
      href: "/my-work",
    });
  }

  // A request that waits on the shop or on Prime is told, not counted: nobody here can act on it.
  const prime = facts.prime ?? [];
  const primeRow = (requests: PrimeLinkRequest[], mine: boolean): BellRow => ({
    key: mine ? "prime" : "prime-others",
    source: "prime",
    icon: Link2,
    tone: mine ? "blue" : "grey",
    title: mine
      ? t(many(requests.length, "Prime link asked", "Prime links asked"), `${countAr(requests.length, LINKS_AR)} برايم`)
      : t(many(requests.length, "Prime link not on you", "Prime links not on you"), `${countAr(requests.length, LINKS_AR)} برايم مو عليك`),
    facts: names(requests.map((r) => r.tenants?.business_name ?? r.tenant_id.slice(0, 8))),
    count: requests.length,
    mine,
    unfolds: { kind: "prime", requests },
  });
  const primeMine = prime.filter((r) => primeWaitsOn(r, can) === "me");
  const primeOthers = prime.filter((r) => primeWaitsOn(r, can) !== "me");
  if (primeMine.length > 0) rows.push(primeRow(primeMine, true));
  if (primeOthers.length > 0) rows.push(primeRow(primeOthers, false));

  const { whatsapp } = facts;
  if (whatsapp && whatsapp.customToSubmit > 0) {
    const n = whatsapp.customToSubmit;
    rows.push({
      key: "custom-messages",
      source: "whatsapp",
      icon: MessageSquareText,
      tone: "blue",
      title: t(many(n, "custom WhatsApp message to submit", "custom WhatsApp messages to submit"), `${countAr(n, MESSAGES_AR)} لازم ترسلها`),
      facts: [t("The shop paid: send it to Meta or decline it", "المتجر دافع: دزها لـ Meta أو ارفضها")],
      count: n,
      mine: can("review_whatsapp_templates"),
      href: "/whatsapp#custom-messages",
    });
  }
  if (whatsapp?.interaktEmpty) {
    rows.push({
      key: "interakt",
      source: "whatsapp",
      icon: MessageCircleWarning,
      tone: "red",
      title: t("Interakt balance is empty", "رصيد Interakt خلصان"),
      notes: [
        t("No shop's WhatsApp messages go out until it is topped up.", "رسائل واتساب كل المتاجر واكفة لحد ما ينشحن."),
        ...(whatsapp.since ? [t(`Since ${formatDayTime(whatsapp.since, now)}`, `من ${formatDayTime(whatsapp.since, now, lang)}`)] : []),
      ],
      count: 1,
      mine: can("review_whatsapp_templates"),
      href: "/whatsapp",
    });
  }

  const { hourly } = facts;
  if (hourly && hourly.jobs.length > 0) {
    const n = hourly.jobs.length;
    const failed = hourly.jobs.every((j) => j.problem === "failed");
    rows.push({
      key: "jobs",
      source: "hourly",
      icon: TimerOff,
      tone: "red",
      title: failed
        ? t(many(n, "scheduled job failed", "scheduled jobs failed"), `${countAr(n, JOBS_AR)} فشلت`)
        : t(many(n, "scheduled job stopped", "scheduled jobs stopped"), `${countAr(n, JOBS_AR)} واكفة`),
      notes: hourly.jobs.map((problem) => jobLine(problem, now, lang)),
      count: 1,
      mine: can("update_settings"),
      href: "/status",
    });
  }
  for (const pause of hourly?.pausesNotLifted ?? []) {
    rows.push({
      key: `pause-${pause.tenant_id}`,
      source: "hourly",
      icon: PauseCircle,
      tone: "red",
      title: t("A pause ended and was not lifted", "إيقاف خلص وما انرفع"),
      facts: [t("lift it on the shop page", "ارفعه من صفحة المتجر"), shopName(pause)],
      count: 1,
      mine: can("reactivate_tenant"),
      href: `/merchants/${pause.tenant_id}`,
    });
  }

  const { billing } = facts;
  if (billing) {
    const missed = [...billing.trialsNotBilled, ...billing.renewalsMissed];
    if (missed.length > 0) {
      rows.push({
        key: "renewals",
        source: "billing",
        icon: CalendarX,
        tone: "red",
        title: t(`The renewal job missed ${many(missed.length, "shop", "shops")}`, `شغلة التجديد فوّتت ${countAr(missed.length, SHOPS_AR)}`),
        facts: names(missed.map(shopName)),
        count: 1,
        mine: can("manage_subscription"),
        ...(missed.length === 1 ? { href: `/merchants/${missed[0].tenant_id}` } : { unfolds: { kind: "billing" as const, check: { ...billing, moneyIssues: [] } } }),
      });
    }
    const groups = moneyFaultsByKind(billing.moneyIssues);
    if (groups.length > 0) {
      const faults = moneyFaults(billing.moneyIssues).length;
      rows.push({
        key: "money",
        source: "billing",
        icon: Scale,
        tone: "red",
        title: t("The money check found a mismatch", "فحص الفلوس لكى شي ما يطابق"),
        facts: [`${t(MONEY_PROBLEM_WORDS[groups[0].kind], MONEY_PROBLEM_WORDS_AR[groups[0].kind])} (${groups[0].issues.length})`, ...(groups.length > 1 ? [`+${faults - groups[0].issues.length}`] : [])],
        count: 1,
        mine: can("adjust_balance"),
        href: "/payments?tab=today",
      });
    }
  }

  // Last: a pause often is on purpose, and Orders still come in.
  if (whatsapp && whatsapp.pausedShops > 0) {
    const n = whatsapp.pausedShops;
    rows.push({
      key: "paused",
      source: "whatsapp",
      icon: MessageCircleOff,
      tone: "amber",
      title: t(`WhatsApp paused for ${many(n, "shop", "shops")}`, `الواتساب متوقف عند ${countAr(n, SHOPS_AR)}`),
      notes: [t("Most of their messages did not arrive, or staff paused them. Orders still come in.", "أغلب رسائلهم ما وصلت، أو الموظفين وكفوها. الطلبات بعدها تجي.")],
      count: 1,
      mine: can("pause_whatsapp"),
      href: "/whatsapp",
    });
  }

  return rows;
}

/** A check whose read failed: what is not known, said in its own row. */
export interface BellFailure {
  source: BellSource;
  icon: LucideIcon;
  /** As it reads after "Could not check". */
  what: string;
  mine: boolean;
}

/** What each read is called when it fails, and the step it takes to act on it. */
const SOURCES: Readonly<Record<BellSource, { en: string; ar: string; needs: AdminAction | null }>> = {
  receipts: { en: "the receipts", ar: "الوصولات", needs: "check_payments" },
  chats: { en: "the support chats", ar: "محادثات الدعم", needs: "handle_support" },
  work: { en: "your late calls and tasks", ar: "اتصالاتك المتأخرة وشغلاتك", needs: null },
  prime: { en: "the Prime link requests", ar: "طلبات ربط برايم", needs: "link_prime" },
  whatsapp: { en: "WhatsApp", ar: "الواتساب", needs: "review_whatsapp_templates" },
  hourly: { en: "the scheduled jobs", ar: "الشغلات المجدولة", needs: "update_settings" },
  billing: { en: "the renewal job and the money check", ar: "شغلة التجديد وفحص الفلوس", needs: "manage_subscription" },
};
export const BELL_SOURCES: readonly BellSource[] = ["receipts", "chats", "work", "prime", "whatsapp", "hourly", "billing"];

export function bellFailure(source: BellSource, can: (action: AdminAction) => boolean, lang: ConsoleLang): BellFailure {
  const { needs, ...words } = SOURCES[source];
  return { source, icon: AlertTriangle, what: words[lang], mine: needs === null || can(needs) };
}
