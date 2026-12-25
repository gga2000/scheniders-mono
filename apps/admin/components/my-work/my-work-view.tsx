"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  BellOff,
  Check,
  CheckCircle2,
  CircleCheck,
  FileText,
  Flag,
  Loader2,
  MessageSquare,
  Phone,
  PhoneCall,
  Plus,
  ScanText,
  Store,
  Target,
  Users,
} from "lucide-react";
import { CountUp, DARK_FILL, EmptyState, QUIET_FILL, ScrollBox, ToneChip, TONE, type Tone } from "@/components/shared/kit";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { CALLS_AR, SHOPS_AR, countAr, daysAr, formatCount, formatDayTime, formatDueTime, formatIQD, formatTime, formatUntil, formatWhen, minutesAr, type ArabicCount } from "@/lib/format";
import { goalMath, type GoalAnswer } from "@/lib/grow";
import {
  dayProgress,
  type MyWork,
  type MyWorkCall,
  type MyWorkChat,
  type MyWorkDone,
  type MyWorkReceipt,
  type MyWorkShop,
  type MyWorkTeamMember,
} from "@/lib/my-work";
import type { StaffTask } from "@/lib/staff-tasks";
import { staffActionText } from "@/lib/staff-actions";
import { staffStepTextAr } from "@/lib/staff-step-words-ar";
import {
  CALL_OUTCOME_LABELS,
  CALL_OUTCOME_LABELS_AR,
  CALL_OUTCOMES,
  SHOP_PROBLEM_LABELS,
  SHOP_PROBLEM_LABELS_AR,
  SHOP_PROBLEMS,
  SUPPORT_TASK_KINDS,
  renewalReason,
  taskLabel,
  type ShopProblemCode,
  type SupportTaskKind,
} from "@/lib/support";
import { cn } from "@/lib/utils";

/*
 * My work (admin app package 4, idea 10): what is the person's today. The
 * view takes its data as props, so the preview page can draw it with sample
 * data.
 */

export interface MyWorkViewProps {
  work: MyWork;
  /** The moment the page counts "late" and "ago" from. */
  now: Date;
  /** The paying-shops goal for the band on top; absent while it loads or when none is set. */
  goal?: GoalAnswer | null;
  /** Opens a shop in the shop window (a plain link when absent). */
  onOpenShop?: (shopId: string) => void;
  /** A super admin may look at anyone's page: picking a name on the team switches to them. */
  onPickPerson?: (personId: string) => void;
  /** The person whose page is open: marked on the team. */
  personId: string;
  /** A super admin gives tasks: the team shows a "+ Task" button per person. */
  onGiveTask?: (personId: string) => void;
  /** Ticks a task off (done true) or back on. Absent on the preview page. */
  onTickTask?: (taskId: string, done: boolean) => void;
  /** The task whose tick is being saved. */
  tickingTaskId?: string | null;
  /** The tasks that repeat, for a super admin: under the team. */
  repeats?: ReactNode;
}

/*
 * Round 2 (Ali, 16 Dec 2026, option A): one to-do list instead of four tall
 * cards. On top a dark band with the day (done against open) and the
 * paying-shops goal; under it one list sorted by what matters, tasks from Ali
 * first in gold, then late calls, chats, receipts, calls on time and shops in
 * trouble; small count chips stand in for the lists that are empty and add up
 * to the band's "to go". Beside the team the list scrolls inside its card, so
 * the page fits one screen; on a phone the page itself scrolls.
 */
export function MyWorkView({ work, now, goal, onOpenShop, onPickPerson, personId, onGiveTask, onTickTask, tickingTaskId, repeats }: MyWorkViewProps) {
  const t = useT();
  return (
    <div className="grid gap-4">
      <DayBand work={work} now={now} goal={goal ?? null} />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <TodoList work={work} now={now} onOpenShop={onOpenShop} onTickTask={onTickTask} tickingTaskId={tickingTaskId ?? null} />
        <aside className="grid min-w-0 grid-cols-1 content-start gap-4" aria-label={t("Your day", "يومك")}>
          <TeamToday
            team={work.team}
            taskCounts={work.tasks.team}
            alertsOn={work.alerts_on}
            personId={personId}
            onPickPerson={onPickPerson}
            onGiveTask={onGiveTask}
          />
          {repeats}
          <DoneToday items={work.done.items} count={work.done.count} now={now} />
        </aside>
      </div>
    </div>
  );
}

/* ------------------------------ shared parts ------------------------------ */

const BUTTON =
  "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/40";
const BUTTON_MAIN = cn(BUTTON, DARK_FILL);
const BUTTON_QUIET = cn(BUTTON, QUIET_FILL);

function OpenShopButton({ shopId, main, onOpenShop }: { shopId: string; main?: boolean; onOpenShop?: (id: string) => void }) {
  const t = useT();
  const label = t("Open shop", "افتح المتجر");
  if (onOpenShop) {
    return (
      <button type="button" className={main ? BUTTON_MAIN : BUTTON_QUIET} onClick={() => onOpenShop(shopId)}>
        <Store className="h-4 w-4" aria-hidden="true" />
        {label}
      </button>
    );
  }
  return (
    <Link href={`/merchants/${shopId}`} className={main ? BUTTON_MAIN : BUTTON_QUIET}>
      <Store className="h-4 w-4" aria-hidden="true" />
      {label}
    </Link>
  );
}

const isTaskKind = (kind: string): kind is SupportTaskKind => (SUPPORT_TASK_KINDS as readonly string[]).includes(kind);

function taskTitle({ kind, topic }: Pick<MyWorkCall, "kind" | "topic">, lang: ConsoleLang): string {
  if (!isTaskKind(kind)) return kind.replace(/_/g, " ");
  return taskLabel({ kind, topic }, lang).title;
}

/** The last call's outcome in Support's words; one it does not know is shown as stored. */
function outcomeWords(outcome: string, lang: ConsoleLang): string {
  const known = CALL_OUTCOMES.find((o) => o === outcome);
  if (!known) return outcome.replace(/_/g, " ");
  return lang === "ar" ? CALL_OUTCOME_LABELS_AR[known] : CALL_OUTCOME_LABELS[known].toLowerCase();
}

/** Between two parts of one line. The dot holds on to the words before it, so no line starts with a dot. */
const DOT = "\u00a0· ";

const HOURS_LATE_AR: ArabicCount = { one: "ساعة", two: "ساعتين", few: "ساعات" };
const TASKS_AR: ArabicCount = { one: "شغلة", two: "شغلتين", few: "شغلات" };
const CHATS_AR: ArabicCount = { one: "محادثة", two: "محادثتين", few: "محادثات" };
const RECEIPTS_AR: ArabicCount = { one: "وصل", two: "وصلين", few: "وصولات" };

/** How late, in whole minutes or hours: "Late 1 h", "متأخر 25 دقيقة". */
function lateWords(dueAt: string, now: Date, lang: ConsoleLang): string {
  const minutes = Math.max(1, Math.floor((now.getTime() - new Date(dueAt).getTime()) / 60_000));
  if (minutes < 60) return lang === "ar" ? `متأخر ${minutesAr(minutes)}` : `Late ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return lang === "ar" ? `متأخر ${countAr(hours, HOURS_LATE_AR)}` : `Late ${hours} h`;
  const days = Math.floor(hours / 24);
  return lang === "ar" ? `متأخر ${daysAr(days)}` : `Late ${days} days`;
}

function callLine(call: MyWorkCall, now: Date, lang: ConsoleLang): string {
  const parts = [taskTitle(call, lang)];
  const why = renewalReason(call.topic, lang);
  if (why) parts.push(why);
  if (call.trial_ends_at && call.shop_status === "trial") {
    parts.push(lang === "ar" ? `التجربة تخلص ${formatUntil(call.trial_ends_at, now, lang)}` : `trial ends ${formatUntil(call.trial_ends_at, now, lang)}`);
  }
  if (call.last_call) {
    const outcome = outcomeWords(call.last_call.outcome, lang);
    parts.push(lang === "ar" ? `آخر اتصال ${formatWhen(call.last_call.created_at, now, lang)}: ${outcome}` : `last call ${formatWhen(call.last_call.created_at, now, lang)}: ${outcome}`);
  }
  return parts.join(DOT);
}

const isProblem = (code: string): code is ShopProblemCode => (SHOP_PROBLEMS as readonly string[]).includes(code);

function problemWord(code: string, lang: ConsoleLang): string {
  if (!isProblem(code)) return code.replace(/_/g, " ");
  return (lang === "ar" ? SHOP_PROBLEM_LABELS_AR : SHOP_PROBLEM_LABELS)[code];
}

/** The problems that stop a shop selling are red; the rest amber. */
const RED_PROBLEMS: ReadonlySet<string> = new Set(["billing_locked", "store_paused", "orders_stopped", "wallet_empty"]);

/* ---------------------------------- band ---------------------------------- */

const RING = 2 * Math.PI * 22;

/** Steps done and work open, tasks from Ali included. */
function dayCounts(work: MyWork): { done: number; open: number; share: number } {
  const base = dayProgress(work);
  const done = base.done;
  const open = base.open + work.tasks.open.length;
  const total = done + open;
  return { done, open, share: total === 0 ? 1 : done / total };
}

function DayBand({ work, now, goal }: { work: MyWork; now: Date; goal: GoalAnswer | null }) {
  const t = useT();
  const lang = useConsoleLang();
  const { done, open, share } = dayCounts(work);
  const clear = open === 0;
  const late = work.calls.late + work.tasks.open.filter((task) => task.late).length;
  const math = goal?.goal ? goalMath(goal.goal, goal.paying_now, goal.paying_4w_ago, now.getTime()) : null;

  return (
    <section
      aria-label={t("Your day", "يومك")}
      className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-[24px] bg-[#1E1E1E] px-5 py-4 text-white shadow-lg shadow-black/10"
    >
      <div className="flex items-center gap-4">
        <div className="relative h-[60px] w-[60px] shrink-0" role="img" aria-label={t(`${done} done, ${open} to go`, `${done} خلصت، ${open} باقي`)}>
          <svg viewBox="0 0 52 52" className="h-full w-full -rotate-90">
            <circle cx="26" cy="26" r="22" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="6" />
            <circle
              cx="26"
              cy="26"
              r="22"
              fill="none"
              stroke="#7fe0a6"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={RING}
              strokeDashoffset={RING * (1 - share)}
              className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-[14px] font-bold tabular-nums">
            <CountUp value={done} format={(n) => String(n)} />
            <span className="text-white/50">/{done + open}</span>
          </span>
        </div>
        <div className="min-w-0">
          <p className="text-[16px] font-semibold leading-snug">
            {clear ? t("All clear today", "اليوم كله خالص") : t(`Today: ${done} done, ${open} to go`, `اليوم: خلصت ${done}، باقي ${open}`)}
          </p>
          <p className={cn("mt-0.5 text-[13px]", late > 0 ? "text-[#fca5a5]" : "text-white/65")}>
            {clear
              ? t("Everything on your list is done.", "كل شي بقائمتك خلص.")
              : late > 0
                ? t(`${late} late: start with those`, `${late} متأخر: ابدي بيهم`)
                : t("Nothing is late.", "ماكو شي متأخر.")}
          </p>
        </div>
      </div>

      {math && goal?.goal && (
        <div className="ms-auto flex min-w-[260px] max-w-[420px] flex-1 items-center gap-3">
          <Target className="h-5 w-5 shrink-0 text-white/60" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[13px] text-white/65">{t("Goal: paying shops", "الهدف: متاجر تدفع")}</p>
              <p className="text-[13px] tabular-nums text-white/65">
                {t(`by ${formatDayTime(`${goal.goal.by}T00:00:00+03:00`, now, lang).split(",")[0]}`, `لحد ${formatDayTime(`${goal.goal.by}T00:00:00+03:00`, now, lang).split("،")[0]}`)}
              </p>
            </div>
            <p className="flex items-baseline gap-2 text-[16px] font-semibold tabular-nums">
              <span lang="en">
                {formatCount(math.now)} <span className="text-white/60">/ {formatCount(math.target)}</span>
              </span>
              <span
                className={cn(
                  "name-dir text-[13px] font-medium",
                  math.state === "reached" || math.state === "on_pace" ? "text-[#7fe0a6]" : "text-[#fcd34d]",
                )}
              >
                {math.state === "reached"
                  ? t("Reached", "وصلنا")
                  : math.state === "on_pace"
                    ? t("On pace", "ماشين صح")
                    : math.state === "past"
                      ? t("Day passed", "فات اليوم")
                      : t(`${math.needPerWeek} a week needed`, `نحتاج ${math.needPerWeek} بالأسبوع`)}
              </span>
            </p>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-[#7fe0a6]" style={{ width: `${Math.round(math.share * 100)}%` }} />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------------------------------- list ---------------------------------- */

type Entry =
  | { key: string; kind: "task"; task: StaffTask }
  | { key: string; kind: "call"; call: MyWorkCall }
  | { key: string; kind: "chat"; chat: MyWorkChat }
  | { key: string; kind: "receipt"; receipt: MyWorkReceipt }
  | { key: string; kind: "shop"; shop: MyWorkShop };

/**
 * The order of the list: tasks from Ali, then late calls, chats waiting,
 * receipts, calls on time today, and shops in trouble last (they wait days,
 * not minutes).
 */
export function todoEntries(work: MyWork): Entry[] {
  const lateCalls = work.calls.items.filter((c) => c.late);
  const onTime = work.calls.items.filter((c) => !c.late);
  return [
    ...work.tasks.open.map((task) => ({ key: `task:${task.id}`, kind: "task" as const, task })),
    ...lateCalls.map((call) => ({ key: `call:${call.id}`, kind: "call" as const, call })),
    ...work.chats.items.map((chat) => ({ key: `chat:${chat.id}`, kind: "chat" as const, chat })),
    ...work.receipts.items.map((receipt) => ({ key: `receipt:${receipt.id}`, kind: "receipt" as const, receipt })),
    ...onTime.map((call) => ({ key: `call:${call.id}`, kind: "call" as const, call })),
    ...work.shops.items.map((shop) => ({ key: `shop:${shop.tenant_id}`, kind: "shop" as const, shop })),
  ];
}

/**
 * The shops of the list that are worked in the shop window, in the list's
 * order, each once: what the window pages through. Chats, receipts and
 * welcome calls have pages of their own.
 */
export function todoShopIds(work: MyWork): string[] {
  const ids = todoEntries(work).flatMap((entry) => {
    if (entry.kind === "call") return entry.call.kind === "welcome_call" ? [] : [entry.call.tenant_id];
    if (entry.kind === "shop") return [entry.shop.tenant_id];
    if (entry.kind === "task") return entry.task.tenant_id ? [entry.task.tenant_id] : [];
    return [];
  });
  return [...new Set(ids)];
}

interface EntryGroup {
  key: string;
  en: string;
  ar: string;
  tone: Tone | "violet";
  entries: Entry[];
}

const GROUPS: Record<string, Omit<EntryGroup, "key" | "entries">> = {
  task: { en: "Tasks for you", ar: "شغلات إلك", tone: "amber" },
  late: { en: "Late calls", ar: "اتصالات متأخرة", tone: "red" },
  chat: { en: "Chats waiting", ar: "محادثات تنتظر", tone: "violet" },
  receipt: { en: "Receipts to check", ar: "وصولات للفحص", tone: "green" },
  call: { en: "Calls today", ar: "اتصالات اليوم", tone: "amber" },
  shop: { en: "Shops in trouble", ar: "متاجر بيها مشكلة", tone: "red" },
};

function groupOf(entry: Entry): string {
  if (entry.kind === "call") return entry.call.late ? "late" : "call";
  return entry.kind;
}

/** The list cut into its kinds, in the list's order, so each kind has its own heading. */
function groupEntries(entries: Entry[]): EntryGroup[] {
  const groups: EntryGroup[] = [];
  for (const entry of entries) {
    const key = groupOf(entry);
    const last = groups.at(-1);
    if (last?.key === key) last.entries.push(entry);
    else groups.push({ key, ...GROUPS[key], entries: [entry] });
  }
  return groups;
}

/** A kind's heading: a coloured bar, the words and how many. */
function GroupHead({ tone, count, children }: { tone: Tone | "violet"; count: number; children: ReactNode }) {
  const bar = tone === "violet" ? "bg-violet-400" : TONE[tone].solid;
  return (
    <h3 className="mb-2 flex items-center gap-2 px-1 text-[13px] font-semibold text-foreground/70">
      <span aria-hidden="true" className={cn("h-3.5 w-1 rounded-full", bar)} />
      {children}
      <span className="tabular-nums text-foreground/70">{count}</span>
      <span aria-hidden="true" className="h-px flex-1 bg-[var(--card-border)]" />
    </h3>
  );
}

function TodoList({
  work,
  now,
  onOpenShop,
  onTickTask,
  tickingTaskId,
}: {
  work: MyWork;
  now: Date;
  onOpenShop?: (id: string) => void;
  onTickTask?: (taskId: string, done: boolean) => void;
  tickingTaskId: string | null;
}) {
  const t = useT();
  const entries = todoEntries(work);
  const doneTasks = work.tasks.done;
  const hidden =
    work.calls.count - work.calls.items.length +
    (work.chats.count - work.chats.items.length) +
    (work.receipts.count - work.receipts.items.length) +
    (work.shops.count - work.shops.items.length);

  return (
    <section aria-label={t("My list today", "شغلي اليوم")} className="pastel-card flex min-w-0 flex-col overflow-hidden p-0">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--card-border)] px-5 py-3.5">
        <h2 className="text-[15px] font-semibold text-foreground">{t("My list today", "شغلي اليوم")}</h2>
        <div className="ms-auto flex flex-wrap gap-1.5">
          <CountChip icon={Flag} count={work.tasks.open.length} tone="amber" label={t("Tasks", "شغلات")} />
          <CountLink href="/support?view=today" icon={Phone} count={work.calls.count} tone={work.calls.late > 0 ? "red" : "amber"} label={t("Calls", "اتصالات")} />
          <CountLink href="/support" icon={MessageSquare} count={work.chats.count} tone="violet" label={t("Chats", "محادثات")} />
          <CountLink href="/payments?tab=receipts" icon={FileText} count={work.receipts.count} tone="green" label={t("Receipts", "وصولات")} />
          <CountLink href="/support?view=needs" icon={AlertTriangle} count={work.shops.count} tone="red" label={t("Shops in trouble", "متاجر بيها مشكلة")} />
        </div>
      </header>

      <ScrollBox className="min-h-[240px] xl:max-h-[calc(100dvh-300px)]">
        {work.calls.unowned > 0 && (
          <p className="mx-3 mt-3 rounded-xl bg-foreground/[0.04] px-3 py-2 text-[13px] text-foreground/70">
            {t(
              `${work.calls.unowned === 1 ? "1 more call is" : `${work.calls.unowned} more calls are`} due on shops with no support person. `,
              `اكو ${countAr(work.calls.unowned, CALLS_AR)} بعد على متاجر ما عدها مسؤول. `,
            )}
            <Link href="/merchants" className="font-semibold text-foreground underline underline-offset-2">
              {t("Give them one on Merchants", "انطيها مسؤول من صفحة المتاجر")}
            </Link>
          </p>
        )}
        {entries.length === 0 && doneTasks.length === 0 ? (
          <EmptyState icon={CircleCheck} title={t("Nothing waiting on you", "ماكو شي ينتظرك")}>
            {t(
              "Tasks given to you, your calls, chats, receipts and shops in trouble line up here, most urgent first.",
              "الشغلات اللي انطوك ياها، اتصالاتك، المحادثات، الوصولات والمتاجر اللي بيها مشكلة تتصف هنا، الأهم أول.",
            )}
          </EmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-3 max-sm:p-2.5">
            {groupEntries(entries).map((group) => (
              <section key={group.key} aria-label={t(group.en, group.ar)}>
                <GroupHead tone={group.tone} count={group.entries.length}>
                  {t(group.en, group.ar)}
                </GroupHead>
                <ul className="grid grid-cols-1 gap-2">
                  {group.entries.map((entry) => (
                    <EntryRow key={entry.key} entry={entry} now={now} onOpenShop={onOpenShop} onTickTask={onTickTask} ticking={entry.kind === "task" && entry.task.id === tickingTaskId} />
                  ))}
                </ul>
              </section>
            ))}
            {doneTasks.length > 0 && (
              <section aria-label={t("Tasks done today", "شغلات خلصت اليوم")}>
                <GroupHead tone="green" count={doneTasks.length}>
                  {t("Tasks done today", "شغلات خلصت اليوم")}
                </GroupHead>
                <ul className="grid grid-cols-1 gap-2">
                  {doneTasks.map((task) => (
                    <TaskRow key={`done:${task.id}`} task={task} now={now} onOpenShop={onOpenShop} onTickTask={onTickTask} ticking={task.id === tickingTaskId} />
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
        {hidden > 0 && (
          <p className="px-5 pb-3 text-[13px] text-foreground/70">
            {t(`${hidden} more on their pages: use the counts above.`, `اكو ${hidden} بعد بصفحاتها: اضغط على الأرقام فوق.`)}
          </p>
        )}
      </ScrollBox>
    </section>
  );
}

const CHIP_TONE: Record<string, string> = {
  violet: "bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-300",
};

interface CountProps {
  icon: LucideIcon;
  count: number;
  tone: Tone | "violet";
  label: string;
}

/** How many of one kind are on the list, in the kind's colour; grey at none. */
function CountChip({ icon: Icon, count, tone, label }: CountProps) {
  const soft = count === 0 ? TONE.grey.soft : tone === "violet" ? CHIP_TONE.violet : TONE[tone].soft;
  return (
    <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold", soft)}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
      <span className="tabular-nums">{count}</span>
    </span>
  );
}

/** The same chip, for a kind that has a page of its own to open. */
function CountLink({ href, ...chip }: CountProps & { href: string }) {
  return (
    <Link href={href} title={chip.label} className="rounded-full transition-opacity hover:opacity-80">
      <CountChip {...chip} />
    </Link>
  );
}

/** One line of the list: a mark, the shop and what to do, a time chip and one button. On a phone the words take the whole width, the chip and the button go under them. */
function Line({
  mark,
  highlight,
  title,
  titleText,
  line,
  lineText,
  side,
  action,
}: {
  mark: ReactNode;
  highlight?: boolean;
  title: ReactNode;
  titleText: string;
  line?: ReactNode;
  lineText?: string;
  side?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <li
      className={cn(
        "flex items-center gap-x-3 gap-y-2 rounded-xl px-3 py-2.5 transition-colors max-sm:flex-wrap max-sm:px-2.5",
        highlight
          ? "border border-amber-300 bg-amber-50 dark:border-amber-400/40 dark:bg-amber-400/10"
          : "border border-[var(--card-border)] bg-[var(--card-bg)] hover:bg-foreground/[0.03]",
      )}
    >
      {mark}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2 truncate text-[14px] font-semibold text-foreground" title={titleText}>
          {title}
        </div>
        {line && (
          <div className="name-dir mt-0.5 text-[13px] text-foreground/70 max-sm:line-clamp-3 sm:truncate" title={lineText}>
            {line}
          </div>
        )}
      </div>
      {(side || action) && (
        <div className="flex shrink-0 items-center gap-3 max-sm:w-full max-sm:shrink max-sm:gap-2 max-sm:ps-11">
          {side && <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:gap-1.5">{side}</div>}
          {action && <div className="ms-auto shrink-0">{action}</div>}
        </div>
      )}
    </li>
  );
}

function KindMark({ icon: Icon, tone }: { icon: LucideIcon; tone: Tone | "violet" }) {
  return (
    <span
      aria-hidden="true"
      className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", tone === "violet" ? CHIP_TONE.violet : TONE[tone].soft)}
    >
      <Icon className="h-4 w-4" />
    </span>
  );
}

/** "#100181", its own item: inside an Arabic line the sign jumped to the far end. */
function ShopNumber({ number }: { number: number }) {
  return <span lang="en" className="shrink-0 text-[13px] font-normal tabular-nums text-foreground/70">#{number}</span>;
}

function ShopName({ name, number }: { name: string; number: number | null }) {
  return (
    <>
      <span className="name-dir min-w-0 truncate" title={name}>{name}</span>
      {number !== null && <ShopNumber number={number} />}
    </>
  );
}

function EntryRow({
  entry,
  now,
  onOpenShop,
  onTickTask,
  ticking,
}: {
  entry: Entry;
  now: Date;
  onOpenShop?: (id: string) => void;
  onTickTask?: (taskId: string, done: boolean) => void;
  ticking: boolean;
}) {
  const t = useT();
  const lang = useConsoleLang();
  if (entry.kind === "task") return <TaskRow task={entry.task} now={now} onOpenShop={onOpenShop} onTickTask={onTickTask} ticking={ticking} />;

  if (entry.kind === "call") {
    const call = entry.call;
    const words = callLine(call, now, lang);
    return (
      <Line
        mark={<KindMark icon={Phone} tone={call.late ? "red" : "amber"} />}
        title={<ShopName name={call.business_name} number={call.display_id} />}
        titleText={call.business_name}
        line={words}
        lineText={words}
        side={call.late ? <ToneChip tone="red">{lateWords(call.due_at, now, lang)}</ToneChip> : <ToneChip tone="grey">{formatTime(call.due_at)}</ToneChip>}
        action={
          call.kind === "welcome_call" ? (
            <Link href={`/setup?shop=${call.tenant_id}`} className={call.late ? BUTTON_MAIN : BUTTON_QUIET}>
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              {t("Set up", "جهّزه")}
            </Link>
          ) : call.phone ? (
            <a href={`tel:${call.phone}`} className={call.late ? BUTTON_MAIN : BUTTON_QUIET}>
              <Phone className="h-4 w-4" aria-hidden="true" />
              {t("Call", "اتصل")}
            </a>
          ) : (
            <OpenShopButton shopId={call.tenant_id} main={call.late} onOpenShop={onOpenShop} />
          )
        }
      />
    );
  }

  if (entry.kind === "chat") {
    const chat = entry.chat;
    const preview = chat.preview || t("(no text)", "(بلا نص)");
    return (
      <Line
        mark={<KindMark icon={MessageSquare} tone="violet" />}
        title={<ShopName name={chat.business_name} number={chat.display_id} />}
        titleText={chat.business_name}
        line={`“${preview}”`}
        lineText={preview}
        side={
          <>
            {chat.free && <ToneChip tone="blue">{t("Free to take", "محد أخذها")}</ToneChip>}
            <ToneChip tone="grey">{formatWhen(chat.waiting_since, now, lang)}</ToneChip>
          </>
        }
        action={
          <Link href={`/support?case=${chat.id}`} className={BUTTON_MAIN}>
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            {t("Reply", "رد")}
          </Link>
        }
      />
    );
  }

  if (entry.kind === "receipt") {
    const r = entry.receipt;
    return (
      <Line
        mark={<KindMark icon={r.second_look ? ScanText : FileText} tone="green" />}
        title={<ShopName name={r.business_name} number={r.display_id} />}
        titleText={r.business_name}
        line={
          <>
            <span lang="en" className="inline-block font-semibold tabular-nums text-foreground">{formatIQD(r.amount_iqd)}</span>
            <span>{DOT}{t(`receipt sent ${formatWhen(r.created_at, now, lang)}`, `وصل انرسل ${formatWhen(r.created_at, now, lang)}`)}</span>
          </>
        }
        lineText={formatIQD(r.amount_iqd)}
        side={
          r.second_look ? (
            <ToneChip tone="blue">{t("Added automatically", "انضاف وحده")}</ToneChip>
          ) : r.mine ? (
            <ToneChip tone="green">{t("Taken by you", "أخذته انت")}</ToneChip>
          ) : (
            <ToneChip tone="blue">{t("Free to take", "محد أخذه")}</ToneChip>
          )
        }
        action={
          <Link href="/payments?tab=receipts" className={r.mine ? BUTTON_MAIN : BUTTON_QUIET}>
            <Check className="h-4 w-4" aria-hidden="true" />
            {t("Check", "افحص")}
          </Link>
        }
      />
    );
  }

  const shop = entry.shop;
  const red = shop.problems.some((p) => RED_PROBLEMS.has(p.code));
  const words = shop.problems.map((p) => problemWord(p.code, lang)).join(DOT);
  return (
    <Line
      mark={<KindMark icon={AlertTriangle} tone={red ? "red" : "amber"} />}
      title={<ShopName name={shop.business_name} number={shop.display_id} />}
      titleText={shop.business_name}
      line={words}
      lineText={words}
      action={<OpenShopButton shopId={shop.tenant_id} main={red} onOpenShop={onOpenShop} />}
    />
  );
}

/** A task from a super admin: a tick box, the gold "From Ali" mark, the words, the shop and the time. */
function TaskRow({
  task,
  now,
  onOpenShop,
  onTickTask,
  ticking,
}: {
  task: StaffTask;
  now: Date;
  onOpenShop?: (id: string) => void;
  onTickTask?: (taskId: string, done: boolean) => void;
  ticking: boolean;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const done = task.done_at !== null;
  const lineText = [task.note, task.business_name].filter(Boolean).join(DOT);
  return (
    <Line
      highlight={!done}
      mark={
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={done ? t("Mark as not done", "رجّعها ما خالصة") : t("Mark as done", "خلصت")}
          disabled={!onTickTask || ticking}
          onClick={() => onTickTask?.(task.id, !done)}
          className="group/tick flex h-8 w-8 shrink-0 items-center justify-center rounded-lg disabled:cursor-default"
        >
          <span
            aria-hidden="true"
            className={cn(
              "flex h-6 w-6 items-center justify-center rounded-md border-2 transition-colors",
              done ? "border-emerald-500 bg-emerald-500 text-white" : "border-amber-500/70 bg-white group-enabled/tick:group-hover/tick:bg-amber-100 dark:bg-transparent",
            )}
          >
            {ticking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : done ? <Check className="h-4 w-4" /> : null}
          </span>
        </button>
      }
      title={
        <span className="flex min-w-0 items-center gap-x-2 gap-y-1 max-sm:flex-wrap">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[13px] font-bold text-amber-950">
            <Flag className="h-3 w-3" aria-hidden="true" />
            <span className="name-dir">{t(`From ${task.from_name}`, `من ${task.from_name}`)}</span>
          </span>
          <span className={cn("name-dir min-w-0 max-sm:line-clamp-3 max-sm:basis-full max-sm:whitespace-normal sm:truncate", done && "text-foreground/70 line-through")} title={task.title}>{task.title}</span>
        </span>
      }
      titleText={task.title}
      line={
        lineText ? (
          <span className="min-w-0 items-baseline gap-2 sm:flex">
            <span className="name-dir min-w-0 max-sm:me-2 sm:truncate" title={lineText}>{lineText}</span>
            {task.business_name && task.display_id !== null && <ShopNumber number={task.display_id} />}
          </span>
        ) : undefined
      }
      lineText={lineText}
      side={
        done ? (
          <ToneChip tone="green">{t(`Done ${formatTime(task.done_at ?? "")}`, `خلصت ${formatTime(task.done_at ?? "")}`)}</ToneChip>
        ) : task.late && task.due_at ? (
          <ToneChip tone="red">{lateWords(task.due_at, now, lang)}</ToneChip>
        ) : task.due_at ? (
          <ToneChip tone="amber">{t(`Due ${formatDueTime(task.due_at, now, lang)}`, `لحد ${formatDueTime(task.due_at, now, lang)}`)}</ToneChip>
        ) : null
      }
      action={task.tenant_id && !done ? <OpenShopButton shopId={task.tenant_id} onOpenShop={onOpenShop} /> : undefined}
    />
  );
}

/* ---------------------------------- done ---------------------------------- */

const doneWords = (item: MyWorkDone, lang: ConsoleLang): string =>
  lang === "ar" ? staffStepTextAr(item.action, item.details) : staffActionText(item.action, item.details);

function DoneToday({ items, count, now }: { items: MyWorkDone[]; count: number; now: Date }) {
  const t = useT();
  const lang = useConsoleLang();
  return (
    <section aria-label={t("Done today", "خلصت اليوم")} className="pastel-card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-foreground">{t("Done today", "خلصت اليوم")}</h2>
        <span className="text-[13px] tabular-nums text-foreground/70">{count}</span>
      </div>
      {items.length === 0 ? (
        <p className="text-[13px] text-foreground/70">
          {t("Your calls, replies and checks today will line up here.", "اتصالاتك وردودك وفحوصاتك اليوم تتصف هنا.")}
        </p>
      ) : (
        <ol className="grid grid-cols-1 gap-2.5">
          {items.slice(0, 5).map((item, i) => (
            <li key={`${item.at}-${i}`} className="flex items-start gap-2.5">
              <span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full", TONE.green.soft)}>
                <Check className="h-3 w-3" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] text-foreground" title={doneWords(item, lang)}>
                  {doneWords(item, lang)}
                </p>
                <div className="flex min-w-0 items-baseline gap-1.5 text-[13px] text-foreground/70">
                  {item.business_name && (
                    <>
                      <span className="name-dir min-w-0 truncate" title={item.business_name}>{item.business_name}</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span className="name-dir shrink-0 tabular-nums">{formatWhen(item.at, now, lang)}</span>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/* ---------------------------------- team ---------------------------------- */

/** What waits on one person, each kind as its icon and count; the words are on the pointer. */
function teamParts(m: MyWorkTeamMember, tasks: number, lang: ConsoleLang): Array<{ icon: LucideIcon; count: number; words: string }> {
  const ar = lang === "ar";
  const en = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return [
    { icon: Flag, count: tasks, words: ar ? countAr(tasks, TASKS_AR) : en(tasks, "task", "tasks") },
    { icon: Phone, count: m.calls, words: ar ? countAr(m.calls, CALLS_AR) : en(m.calls, "call", "calls") },
    { icon: MessageSquare, count: m.chats, words: ar ? countAr(m.chats, CHATS_AR) : en(m.chats, "chat", "chats") },
    { icon: AlertTriangle, count: m.shops, words: ar ? `${countAr(m.shops, SHOPS_AR)} بمشكلة` : en(m.shops, "shop in trouble", "shops in trouble") },
    { icon: FileText, count: m.receipts, words: ar ? countAr(m.receipts, RECEIPTS_AR) : en(m.receipts, "receipt", "receipts") },
  ].filter((part) => part.count > 0);
}

function TeamToday({
  team,
  taskCounts,
  alertsOn,
  personId,
  onPickPerson,
  onGiveTask,
}: {
  team: MyWorkTeamMember[];
  taskCounts: Record<string, number>;
  alertsOn: string[];
  personId: string;
  onPickPerson?: (id: string) => void;
  onGiveTask?: (id: string) => void;
}) {
  const t = useT();
  const lang = useConsoleLang();
  return (
    <section aria-label={t("Team today", "الفريق اليوم")} className="pastel-card p-5">
      <div className="mb-3 flex items-center gap-2">
        <Users className="h-4 w-4 text-foreground/70" aria-hidden="true" />
        <h2 className="text-[15px] font-semibold text-foreground">{t("Team today", "الفريق اليوم")}</h2>
      </div>
      <ul className="grid grid-cols-1 gap-1">
        {team.map((m) => {
          const me = m.id === personId;
          const parts = teamParts(m, taskCounts[m.id] ?? 0, lang);
          const body = (
            <>
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold",
                  me ? "bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E]" : TONE.grey.soft,
                )}
              >
                {(Array.from(m.name.trim())[0] ?? "?").toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 text-start">
                <span className="flex items-center gap-2 text-[13px]">
                  <span className="name-dir min-w-0 flex-1 truncate font-semibold text-foreground" title={m.name}>{m.name}</span>
                  {!alertsOn.includes(m.id) && (
                    <span className="shrink-0 text-[var(--ink-amber)]" title={t("No alerts on any device", "ماكو تنبيهات على أي جهاز")}>
                      <BellOff className="h-4 w-4" role="img" aria-label={t("Alerts are off", "التنبيهات مطفية")} />
                    </span>
                  )}
                  <span className="inline-flex shrink-0 items-center gap-1 tabular-nums text-foreground/70" title={t("Done today", "خلصت اليوم")}>
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="name-dir">{t(`${m.done} done`, `خلّص ${m.done}`)}</span>
                  </span>
                </span>
                {parts.length === 0 ? (
                  <span className="name-dir block text-[13px] text-foreground/70">{t("Nothing waiting", "ماكو شي ينتظر")}</span>
                ) : (
                  <span className="mt-0.5 flex flex-wrap gap-x-2.5 text-[13px] tabular-nums text-foreground/70">
                    {parts.map(({ icon: Icon, count, words }) => (
                      <span key={words} title={words} className="inline-flex items-center gap-1">
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span aria-hidden="true">{count}</span>
                        <span className="sr-only">{words}</span>
                      </span>
                    ))}
                  </span>
                )}
              </span>
            </>
          );
          return (
            <li key={m.id} className="flex items-center gap-1">
              {onPickPerson ? (
                <button
                  type="button"
                  onClick={() => onPickPerson(m.id)}
                  aria-current={me ? "true" : undefined}
                  className={cn(
                    "flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-foreground/5",
                    me && "bg-foreground/[0.04]",
                  )}
                >
                  {body}
                </button>
              ) : (
                <div className={cn("flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2", me && "bg-foreground/[0.04]")}>{body}</div>
              )}
              {onGiveTask && (
                <button
                  type="button"
                  onClick={() => onGiveTask(m.id)}
                  title={t(`Give ${m.name} a task`, `انطي ${m.name} شغلة`)}
                  aria-label={t(`Give ${m.name} a task`, `انطي ${m.name} شغلة`)}
                  className={cn("inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors", DARK_FILL)}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
