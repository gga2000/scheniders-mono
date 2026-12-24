"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  BellOff,
  Check,
  CircleCheck,
  FileText,
  Flag,
  Headset,
  Loader2,
  MessageSquare,
  Phone,
  PhoneCall,
  Plus,
  Store,
  Target,
  Users,
} from "lucide-react";
import { CountUp, EmptyState, ToneChip, TONE, type Tone } from "@/components/shared/kit";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { formatCount, formatDayTime, formatIQD, formatTime, formatUntil, formatWhen } from "@/lib/format";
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
import {
  SHOP_PROBLEM_LABELS,
  SHOP_PROBLEM_LABELS_AR,
  SHOP_PROBLEMS,
  SUPPORT_TASK_KINDS,
  SUPPORT_TASK_LABELS,
  SUPPORT_TASK_LABELS_AR,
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
 * trouble; small count chips stand in for the lists that are empty. The list
 * scrolls inside its card, so the page fits one screen.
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
const BUTTON_MAIN = cn(BUTTON, "bg-[#1E1E1E] text-white hover:bg-[#2D2D2D] dark:bg-white dark:text-[#1E1E1E]");
const BUTTON_QUIET = cn(BUTTON, "border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:bg-foreground/5");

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

function taskTitle(kind: string, lang: ConsoleLang): string {
  if (!isTaskKind(kind)) return kind.replace(/_/g, " ");
  return (lang === "ar" ? SUPPORT_TASK_LABELS_AR : SUPPORT_TASK_LABELS)[kind].title;
}

const CALL_OUTCOMES: Record<string, { en: string; ar: string }> = {
  answered: { en: "answered", ar: "جاوب" },
  no_answer: { en: "no answer", ar: "ما جاوب" },
  busy: { en: "line busy", ar: "الخط مشغول" },
  call_later: { en: "asked to call later", ar: "طلب نتصل بعدين" },
  wrong_number: { en: "wrong number", ar: "الرقم غلط" },
};

/** How late, in whole minutes or hours: "Late 1 h", "متأخر 25 دقيقة". */
function lateWords(dueAt: string, now: Date, lang: ConsoleLang): string {
  const minutes = Math.max(1, Math.floor((now.getTime() - new Date(dueAt).getTime()) / 60_000));
  if (minutes < 60) return lang === "ar" ? `متأخر ${minutes} دقيقة` : `Late ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return lang === "ar" ? `متأخر ${hours} ساعة` : `Late ${hours} h`;
  const days = Math.floor(hours / 24);
  return lang === "ar" ? `متأخر ${days} يوم` : `Late ${days} days`;
}

function callLine(call: MyWorkCall, now: Date, lang: ConsoleLang): string {
  const parts = [taskTitle(call.kind, lang)];
  if (call.topic) parts.push(call.topic);
  if (call.trial_ends_at && call.shop_status === "trial") {
    parts.push(lang === "ar" ? `التجربة تخلص ${formatUntil(call.trial_ends_at, now, lang)}` : `trial ends ${formatUntil(call.trial_ends_at, now, lang)}`);
  }
  if (call.last_call) {
    const said = CALL_OUTCOMES[call.last_call.outcome];
    const outcome = said ? (lang === "ar" ? said.ar : said.en) : call.last_call.outcome.replace(/_/g, " ");
    parts.push(lang === "ar" ? `آخر اتصال ${formatWhen(call.last_call.created_at, now, lang)}: ${outcome}` : `last call ${formatWhen(call.last_call.created_at, now, lang)}: ${outcome}`);
  }
  return parts.join(" · ");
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
            <p className="text-[16px] font-semibold tabular-nums">
              {formatCount(math.now)} <span className="text-white/50">/ {formatCount(math.target)}</span>
              <span
                className={cn(
                  "ms-2 text-[13px] font-medium",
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

interface EntryGroup {
  key: string;
  en: string;
  ar: string;
  tone: Tone | "violet";
  entries: Entry[];
}

const GROUPS: Record<string, Omit<EntryGroup, "key" | "entries">> = {
  task: { en: "From Ali", ar: "من علي", tone: "amber" },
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
      <span className="tabular-nums text-foreground/45">{count}</span>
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
          <CountLink href="/support?view=today" icon={Phone} count={work.calls.count} tone={work.calls.late > 0 ? "red" : "amber"} label={t("Calls", "اتصالات")} />
          <CountLink href="/support" icon={MessageSquare} count={work.chats.count} tone="violet" label={t("Chats", "محادثات")} />
          <CountLink href="/payments?tab=receipts" icon={FileText} count={work.receipts.count} tone="green" label={t("Receipts", "وصولات")} />
          <CountLink href="/support?view=needs" icon={AlertTriangle} count={work.shops.count} tone="red" label={t("Shops in trouble", "متاجر بيها مشكلة")} />
        </div>
      </header>

      {work.calls.unowned > 0 && (
        <p className="mx-5 mt-3 rounded-xl bg-foreground/[0.04] px-3 py-2 text-[13px] text-foreground/70">
          {t(
            `${work.calls.unowned} more calls due on shops with no support person. Give them an owner on Merchants.`,
            `اكو ${work.calls.unowned} اتصال بعد على متاجر ما عدها مسؤول. انطيها مسؤول من صفحة التجار.`,
          )}
        </p>
      )}

      <div className="max-h-[calc(100dvh-300px)] min-h-[240px] overflow-y-auto">
        {entries.length === 0 && doneTasks.length === 0 ? (
          <EmptyState icon={CircleCheck} title={t("Nothing waiting on you", "ماكو شي ينتظرك")}>
            {t(
              "Tasks from Ali, your calls, chats, receipts and shops in trouble line up here, most urgent first.",
              "شغل علي، اتصالاتك، المحادثات، الوصولات والمتاجر اللي بيها مشكلة تتصف هنا، الأهم أول.",
            )}
          </EmptyState>
        ) : (
          <div className="grid gap-4 p-3">
            {groupEntries(entries).map((group) => (
              <section key={group.key} aria-label={t(group.en, group.ar)}>
                <GroupHead tone={group.tone} count={group.entries.length}>
                  {t(group.en, group.ar)}
                </GroupHead>
                <ul className="grid gap-2">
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
                <ul className="grid gap-2">
                  {doneTasks.map((task) => (
                    <TaskRow key={`done:${task.id}`} task={task} now={now} onOpenShop={onOpenShop} onTickTask={onTickTask} ticking={task.id === tickingTaskId} />
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
        {hidden > 0 && (
          <p className="px-5 pb-3 text-[13px] text-foreground/60">
            {t(`${hidden} more on their pages: use the counts above.`, `اكو ${hidden} بعد بصفحاتها: دوس على الأرقام فوق.`)}
          </p>
        )}
      </div>
    </section>
  );
}

const CHIP_TONE: Record<string, string> = {
  violet: "bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-300",
};

function CountLink({ href, icon: Icon, count, tone, label }: { href: string; icon: LucideIcon; count: number; tone: Tone | "violet"; label: string }) {
  const soft = count === 0 ? TONE.grey.soft : tone === "violet" ? CHIP_TONE.violet : TONE[tone].soft;
  return (
    <Link
      href={href}
      title={label}
      className={cn("inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold transition-opacity hover:opacity-80", soft)}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
      <span className="tabular-nums">{count}</span>
    </Link>
  );
}

/** One line of the list: a mark, the shop and what to do, a time chip and one button. */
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
        "flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors",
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
          <div className="mt-0.5 truncate text-[13px] text-foreground/65" title={lineText}>
            {line}
          </div>
        )}
      </div>
      {side && <div className="hidden shrink-0 items-center gap-2 sm:flex">{side}</div>}
      {action && <div className="shrink-0">{action}</div>}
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

function ShopName({ name, number }: { name: string; number: number | null }) {
  return (
    <>
      <span className="truncate" title={name}>{name}</span>
      {number !== null && <span className="shrink-0 text-[13px] font-normal tabular-nums text-foreground/50">#{number}</span>}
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
        line={<span className="text-foreground/80">“{preview}”</span>}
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
        mark={<KindMark icon={FileText} tone="green" />}
        title={<ShopName name={r.business_name} number={r.display_id} />}
        titleText={r.business_name}
        line={
          <>
            <span className="font-semibold tabular-nums text-foreground">{formatIQD(r.amount_iqd)}</span>
            <span> · {t(`receipt sent ${formatWhen(r.created_at, now, lang)}`, `وصل انرسل ${formatWhen(r.created_at, now, lang)}`)}</span>
          </>
        }
        lineText={formatIQD(r.amount_iqd)}
        side={r.mine ? <ToneChip tone="green">{t("Taken by you", "أخذته انت")}</ToneChip> : <ToneChip tone="grey">{t("Nobody took it", "محد أخذه")}</ToneChip>}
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
  const words = shop.problems.map((p) => problemWord(p.code, lang)).join(" · ");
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

/** A task from Ali: a tick box, the gold "from Ali" mark, the words, the shop and the time. */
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
  const shopWords = task.business_name ? `${task.business_name}${task.display_id !== null ? ` #${task.display_id}` : ""}` : null;
  const lineText = [task.note, shopWords].filter(Boolean).join(" · ");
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
          className={cn(
            "flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors disabled:cursor-default",
            done ? "border-emerald-500 bg-emerald-500 text-white" : "border-amber-500/70 bg-white hover:bg-amber-100 dark:bg-transparent",
          )}
        >
          {ticking ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : done ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
        </button>
      }
      title={
        <>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[13px] font-bold text-amber-950">
            <Flag className="h-3 w-3" aria-hidden="true" />
            {t(`From ${task.from_name}`, `من ${task.from_name}`)}
          </span>
          <span className={cn("truncate", done && "text-foreground/50 line-through")} title={task.title}>{task.title}</span>
        </>
      }
      titleText={task.title}
      line={lineText || undefined}
      lineText={lineText}
      side={
        done ? (
          <ToneChip tone="green">{t(`Done ${formatTime(task.done_at ?? "")}`, `خلصت ${formatTime(task.done_at ?? "")}`)}</ToneChip>
        ) : task.late && task.due_at ? (
          <ToneChip tone="red">{lateWords(task.due_at, now, lang)}</ToneChip>
        ) : task.due_at ? (
          <ToneChip tone="amber">{t(`By ${formatDayTime(task.due_at, now, lang)}`, `لحد ${formatDayTime(task.due_at, now, lang)}`)}</ToneChip>
        ) : null
      }
      action={task.tenant_id && !done ? <OpenShopButton shopId={task.tenant_id} onOpenShop={onOpenShop} /> : undefined}
    />
  );
}

/* ---------------------------------- done ---------------------------------- */

const DONE_AR: Record<string, string> = {
  support_reply: "رد على محادثة",
  support_task_logged: "سجّل اتصال",
  support_shop_call_logged: "سجّل اتصال",
  support_case_solved: "حل محادثة",
  approve_topup_request: "وافق على وصل",
  reject_topup_request: "رفض وصل",
  claim_topup_request: "أخذ وصل للفحص",
  take_over_topup_request: "أخذ وصل من زميل",
  update_tags: "غيّر علامات متجر",
  add_note: "كتب ملاحظة",
  extend_trial: "مدّد تجربة",
  link_prime: "ربط متجر بـ Prime",
  convert_lead: "حوّل عميل لمتجر",
  edit_lead: "عدّل عميل",
  money_reminder: "ذكّر متجر بالدفع",
  staff_task_done: "خلّص شغلة",
  staff_task_given: "انطى شغلة",
};

function doneWords(item: MyWorkDone, lang: ConsoleLang): string {
  if (item.action === "support_reply") return lang === "ar" ? DONE_AR.support_reply : "Answered a chat";
  if (lang === "ar" && DONE_AR[item.action]) return DONE_AR[item.action];
  return staffActionText(item.action, item.details);
}

function DoneToday({ items, count, now }: { items: MyWorkDone[]; count: number; now: Date }) {
  const t = useT();
  const lang = useConsoleLang();
  return (
    <section aria-label={t("Done today", "خلصت اليوم")} className="pastel-card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-foreground">{t("Done today", "خلصت اليوم")}</h2>
        <span className="text-[13px] tabular-nums text-foreground/60">{count}</span>
      </div>
      {items.length === 0 ? (
        <p className="text-[13px] text-foreground/60">
          {t("Your calls, replies and checks today will line up here.", "اتصالاتك وردودك وفحوصاتك اليوم تتصف هنا.")}
        </p>
      ) : (
        <ol className="grid gap-2.5">
          {items.slice(0, 5).map((item, i) => (
            <li key={`${item.at}-${i}`} className="flex items-start gap-2.5">
              <span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full", TONE.green.soft)}>
                <Check className="h-3 w-3" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] text-foreground" title={doneWords(item, lang)}>
                  {doneWords(item, lang)}
                  {item.business_name && <span className="text-foreground/60"> · {item.business_name}</span>}
                </p>
                <p className="text-[13px] tabular-nums text-foreground/50">{formatWhen(item.at, now, lang)}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/* ---------------------------------- team ---------------------------------- */

function teamLine(m: MyWorkTeamMember, tasks: number, lang: ConsoleLang): string {
  const parts: string[] = [];
  const ar = lang === "ar";
  if (tasks) parts.push(ar ? `${tasks} من علي` : `${tasks} from Ali`);
  if (m.calls) parts.push(ar ? `${m.calls} اتصال` : `${m.calls} call${m.calls === 1 ? "" : "s"}`);
  if (m.chats) parts.push(ar ? `${m.chats} محادثة` : `${m.chats} chat${m.chats === 1 ? "" : "s"}`);
  if (m.shops) parts.push(ar ? `${m.shops} متجر بمشكلة` : `${m.shops} shop${m.shops === 1 ? "" : "s"} in trouble`);
  if (m.receipts) parts.push(ar ? `${m.receipts} وصل` : `${m.receipts} receipt${m.receipts === 1 ? "" : "s"}`);
  if (parts.length === 0) return ar ? "ماكو شي ينتظر" : "Nothing waiting";
  return parts.join(" · ");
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
        <Users className="h-4 w-4 text-foreground/60" aria-hidden="true" />
        <h2 className="text-[15px] font-semibold text-foreground">{t("Team today", "الفريق اليوم")}</h2>
      </div>
      <ul className="grid grid-cols-1 gap-1">
        {team.map((m) => {
          const me = m.id === personId;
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
                <span className="block truncate text-[13px] font-semibold text-foreground" title={m.name}>{m.name}</span>
                <span className="block truncate text-[13px] text-foreground/60" title={teamLine(m, taskCounts[m.id] ?? 0, lang)}>{teamLine(m, taskCounts[m.id] ?? 0, lang)}</span>
              </span>
              {!alertsOn.includes(m.id) && (
                <span className="shrink-0 text-[var(--ink-amber)]" title={t("No alerts on any device", "ماكو تنبيهات على أي جهاز")}>
                  <BellOff className="h-4 w-4" role="img" aria-label={t("Alerts are off", "التنبيهات مطفية")} />
                </span>
              )}
              <span className="shrink-0 text-[13px] tabular-nums text-foreground/60" title={t("Done today", "خلصت اليوم")}>
                <Headset className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
                {m.done}
              </span>
            </>
          );
          return (
            <li key={m.id} className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
              {onPickPerson ? (
                <button
                  type="button"
                  onClick={() => onPickPerson(m.id)}
                  aria-current={me ? "true" : undefined}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-foreground/5",
                    me && "bg-foreground/[0.04]",
                  )}
                >
                  {body}
                </button>
              ) : (
                <div className={cn("flex items-center gap-3 rounded-xl px-2 py-2", me && "bg-foreground/[0.04]")}>{body}</div>
              )}
              </div>
              {onGiveTask && (
                <button
                  type="button"
                  onClick={() => onGiveTask(m.id)}
                  title={t(`Give ${m.name} a task`, `انطي ${m.name} شغلة`)}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#1E1E1E] px-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#2D2D2D] dark:bg-white dark:text-[#1E1E1E]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("Task", "شغلة")}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
