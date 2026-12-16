"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CircleCheck,
  FileText,
  Headset,
  MessageSquare,
  Phone,
  Store,
  UserRound,
  Users,
} from "lucide-react";
import { CountUp, EmptyState, IconTile, StripCard, ToneChip, TONE, type Tone } from "@/components/shared/kit";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { formatIQD, formatTime, formatUntil, formatWhen } from "@/lib/format";
import {
  dayProgress,
  oldestWaiting,
  type MyWork,
  type MyWorkCall,
  type MyWorkChat,
  type MyWorkDone,
  type MyWorkReceipt,
  type MyWorkShop,
  type MyWorkTeamMember,
} from "@/lib/my-work";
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
 * My work (admin app package 4, idea 10; screen 4 on the build plan board):
 * one list per person of what is theirs today, most urgent on top, with a
 * ring for the day. Four short lists (calls due, chats waiting, my shops in
 * trouble, receipts), each at most 8 rows with its full count and a link to
 * the page that owns it. The view takes its data as props, so the preview
 * page can draw it with sample data.
 */

export interface MyWorkViewProps {
  work: MyWork;
  /** The moment the page counts "late" and "ago" from. */
  now: Date;
  /** Opens a shop in the shop window (a plain link when absent). */
  onOpenShop?: (shopId: string) => void;
  /** A super admin may look at anyone's page: picking a name on Team today switches to them. */
  onPickPerson?: (personId: string) => void;
  /** The person whose page is open: marked on Team today. */
  personId: string;
}

export function MyWorkView({ work, now, onOpenShop, onPickPerson, personId }: MyWorkViewProps) {
  const t = useT();
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid min-w-0 content-start gap-4">
        <CallsCard calls={work.calls} now={now} onOpenShop={onOpenShop} />
        <ChatsCard chats={work.chats} now={now} />
        <ShopsCard shops={work.shops} onOpenShop={onOpenShop} />
        <ReceiptsCard receipts={work.receipts} now={now} />
      </div>
      <aside className="grid min-w-0 content-start gap-4" aria-label={t("Your day", "يومك")}>
        <DayRing work={work} now={now} />
        <DoneToday items={work.done.items} count={work.done.count} now={now} />
        <TeamToday team={work.team} personId={personId} onPickPerson={onPickPerson} />
      </aside>
    </div>
  );
}

/* ------------------------------ shared parts ------------------------------ */

/** A list card: icon, title, count, rows, and the link to the page that owns the list. */
function WorkCard({
  icon,
  tone,
  title,
  count,
  countLabel,
  seeAll,
  note,
  children,
}: {
  icon: LucideIcon;
  tone: Tone;
  title: string;
  count: number;
  countLabel: string;
  seeAll: { href: string; label: string };
  note?: ReactNode;
  children: ReactNode;
}) {
  const t = useT();
  const shown = count > 0;
  return (
    <section aria-label={title} className="pastel-card overflow-hidden p-0">
      <header className="flex items-center gap-3 px-5 pt-4 pb-3">
        <IconTile icon={icon} tone={shown ? tone : "grey"} size="sm" />
        <h2 className="text-[15px] font-semibold text-foreground">{title}</h2>
        <ToneChip tone={shown ? tone : "grey"} title={countLabel}>
          <span className="tabular-nums">{count}</span>
        </ToneChip>
        <Link
          href={seeAll.href}
          className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[13px] font-medium text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground"
        >
          {count > 8 ? t(`See all ${count}`, `شوف الكل (${count})`) : seeAll.label}
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </header>
      {note}
      <ul className="divide-y divide-[var(--card-border)] border-t border-[var(--card-border)]">{children}</ul>
    </section>
  );
}

/** One row: who on the left, what in the middle, when and the action on the right. */
function WorkRow({
  shop,
  tone,
  line,
  lineTitle,
  side,
  action,
}: {
  shop: { name: string; number: number | null };
  tone: Tone;
  line: ReactNode;
  /** The line in words, for its hover title when it is cut. */
  lineTitle: string;
  side?: ReactNode;
  action: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-foreground/[0.02]">
      <ShopMark name={shop.name} tone={tone} />
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-[14px] font-semibold text-foreground" title={shop.name}>
            {shop.name}
          </span>
          {shop.number !== null && <span className="shrink-0 text-[13px] tabular-nums text-foreground/50">#{shop.number}</span>}
        </p>
        <div className="mt-0.5 truncate text-[13px] text-foreground/70" title={lineTitle}>
          {line}
        </div>
      </div>
      {side && <div className="hidden shrink-0 items-center gap-2 sm:flex">{side}</div>}
      <div className="shrink-0">{action}</div>
    </li>
  );
}

/** The shop's first letter on a soft square of the row's tone. */
function ShopMark({ name, tone }: { name: string; tone: Tone }) {
  const letter = Array.from(name.trim())[0] ?? "?";
  return (
    <span
      aria-hidden="true"
      className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[15px] font-bold", TONE[tone].soft)}
    >
      {letter}
    </span>
  );
}

const BUTTON =
  "inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/40";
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

/** What a list says when its part of the day is clear. */
function ClearRow({ icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <li>
      <EmptyState icon={icon} title={title}>
        {children}
      </EmptyState>
    </li>
  );
}

/* --------------------------------- calls --------------------------------- */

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
  return lang === "ar" ? `متأخر ${hours} ساعة` : `Late ${hours} h`;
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

function CallsCard({ calls, now, onOpenShop }: { calls: MyWork["calls"]; now: Date; onOpenShop?: (id: string) => void }) {
  const t = useT();
  const lang = useConsoleLang();
  return (
    <WorkCard
      icon={Phone}
      tone={calls.late > 0 ? "red" : "amber"}
      title={t("Calls due", "اتصالات اليوم")}
      count={calls.count}
      countLabel={t(`${calls.count} calls due today, ${calls.late} late`, `${calls.count} اتصال اليوم، ${calls.late} متأخر`)}
      seeAll={{ href: "/support?view=today", label: t("Support desk", "مكتب الدعم") }}
      note={
        calls.unowned > 0 ? (
          <p className="mx-5 mb-3 flex items-center gap-2 rounded-xl bg-foreground/[0.04] px-3 py-2 text-[13px] text-foreground/70">
            <UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t(
              `${calls.unowned} more due on shops with no support person. Give them an owner on Merchants.`,
              `اكو ${calls.unowned} بعد على متاجر ما عدها مسؤول. انطيها مسؤول من صفحة التجار.`,
            )}
          </p>
        ) : null
      }
    >
      {calls.items.length === 0 ? (
        <ClearRow icon={CircleCheck} title={t("No calls due", "ماكو اتصالات")}>
          {t("Calls on your shops that fall due today show here, late ones first.", "اتصالات متاجرك اللي وقتها اليوم تطلع هنا، المتأخرة أول.")}
        </ClearRow>
      ) : (
        calls.items.map((call) => (
          <WorkRow
            key={call.id}
            shop={{ name: call.business_name, number: call.display_id }}
            tone={call.late ? "red" : "amber"}
            line={callLine(call, now, lang)}
            lineTitle={callLine(call, now, lang)}
            side={
              call.late ? (
                <ToneChip tone="red">{lateWords(call.due_at, now, lang)}</ToneChip>
              ) : (
                <ToneChip tone="grey">{formatTime(call.due_at)}</ToneChip>
              )
            }
            action={
              call.phone ? (
                <a href={`tel:${call.phone}`} className={call.late ? BUTTON_MAIN : BUTTON_QUIET}>
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  {t("Call", "اتصل")}
                </a>
              ) : (
                <OpenShopButton shopId={call.tenant_id} main={call.late} onOpenShop={onOpenShop} />
              )
            }
          />
        ))
      )}
    </WorkCard>
  );
}

/* --------------------------------- chats --------------------------------- */

function ChatsCard({ chats, now }: { chats: MyWork["chats"]; now: Date }) {
  const t = useT();
  const lang = useConsoleLang();
  return (
    <WorkCard
      icon={MessageSquare}
      tone="violet"
      title={t("Chats waiting on me", "محادثات تنتظرني")}
      count={chats.count}
      countLabel={t(`${chats.count} chats waiting`, `${chats.count} محادثة تنتظر`)}
      seeAll={{ href: "/support", label: t("Support", "الدعم") }}
    >
      {chats.items.length === 0 ? (
        <ClearRow icon={CircleCheck} title={t("No chat is waiting", "ماكو محادثة تنتظر")}>
          {t("A merchant's message on your shops, or one nobody took yet, shows here.", "رسالة تاجر من متاجرك، أو وحدة محد أخذها بعد، تطلع هنا.")}
        </ClearRow>
      ) : (
        chats.items.map((chat) => (
          <WorkRow
            key={chat.id}
            shop={{ name: chat.business_name, number: chat.display_id }}
            tone="violet"
            lineTitle={`“${chat.preview}” · ${formatWhen(chat.waiting_since, now, lang)}`}
            line={
              <>
                <span className="text-foreground/80">“{chat.preview || t("(no text)", "(بلا نص)")}”</span>
                <span> · {formatWhen(chat.waiting_since, now, lang)}</span>
              </>
            }
            side={chat.free ? <ToneChip tone="blue">{t("Free to take", "محد أخذها")}</ToneChip> : null}
            action={
              <Link href={`/support?case=${chat.id}`} className={BUTTON_MAIN}>
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                {t("Reply", "رد")}
              </Link>
            }
          />
        ))
      )}
    </WorkCard>
  );
}

/* --------------------------------- shops --------------------------------- */

const isProblem = (code: string): code is ShopProblemCode => (SHOP_PROBLEMS as readonly string[]).includes(code);

function problemWord(code: string, lang: ConsoleLang): string {
  if (!isProblem(code)) return code.replace(/_/g, " ");
  return (lang === "ar" ? SHOP_PROBLEM_LABELS_AR : SHOP_PROBLEM_LABELS)[code];
}

/** The problems that stop a shop selling are red; the rest amber. */
const RED_PROBLEMS: ReadonlySet<string> = new Set(["billing_locked", "store_paused", "orders_stopped", "wallet_empty"]);

function ShopsCard({ shops, onOpenShop }: { shops: MyWork["shops"]; onOpenShop?: (id: string) => void }) {
  const t = useT();
  const lang = useConsoleLang();
  return (
    <WorkCard
      icon={AlertTriangle}
      tone="red"
      title={t("My shops in trouble", "متاجري اللي بيها مشكلة")}
      count={shops.count}
      countLabel={t(`${shops.count} of your shops need a look`, `${shops.count} من متاجرك تحتاج نظرة`)}
      seeAll={{ href: "/support?view=needs", label: t("Needs us", "يحتاجونا") }}
    >
      {shops.items.length === 0 ? (
        <ClearRow icon={CircleCheck} title={t("Your shops are fine", "متاجرك كلها زينة")}>
          {t("A locked shop, an empty wallet, stopped orders or a failing courier link shows here.", "متجر مقفول، محفظة فارغة، طلبات واكفة أو ربط مندوب يفشل، يطلع هنا.")}
        </ClearRow>
      ) : (
        shops.items.map((shop: MyWorkShop) => {
          const red = shop.problems.some((p) => RED_PROBLEMS.has(p.code));
          return (
            <WorkRow
              key={shop.tenant_id}
              shop={{ name: shop.business_name, number: shop.display_id }}
              tone={red ? "red" : "amber"}
              lineTitle={shop.problems.map((p) => problemWord(p.code, lang)).join(" · ")}
              line={
                <span className="flex flex-wrap gap-1.5">
                  {shop.problems.map((p) => (
                    <ToneChip key={p.code} tone={RED_PROBLEMS.has(p.code) ? "red" : "amber"} className="py-0.5">
                      {problemWord(p.code, lang)}
                    </ToneChip>
                  ))}
                </span>
              }
              action={<OpenShopButton shopId={shop.tenant_id} main={red} onOpenShop={onOpenShop} />}
            />
          );
        })
      )}
    </WorkCard>
  );
}

/* -------------------------------- receipts -------------------------------- */

function ReceiptsCard({ receipts, now }: { receipts: MyWork["receipts"]; now: Date }) {
  const t = useT();
  const lang = useConsoleLang();
  return (
    <WorkCard
      icon={FileText}
      tone="green"
      title={t("Receipts to check", "وصولات للفحص")}
      count={receipts.count}
      countLabel={t(`${receipts.count} receipts waiting, ${receipts.mine} taken by you`, `${receipts.count} وصل ينتظر، ${receipts.mine} أخذتها انت`)}
      seeAll={{ href: "/payments?tab=receipts", label: t("Payments", "الدفعات") }}
    >
      {receipts.items.length === 0 ? (
        <ClearRow icon={CircleCheck} title={t("Nothing waiting", "ماكو شي ينتظر")}>
          {t("Transfer receipts you took, or nobody took yet, show here.", "وصولات التحويل اللي أخذتها، أو محد أخذها بعد، تطلع هنا.")}
        </ClearRow>
      ) : (
        receipts.items.map((r: MyWorkReceipt) => (
          <WorkRow
            key={r.id}
            shop={{ name: r.business_name, number: r.display_id }}
            tone="green"
            lineTitle={formatIQD(r.amount_iqd)}
            line={
              <>
                <span className="font-semibold tabular-nums text-foreground">{formatIQD(r.amount_iqd)}</span>
                <span> · {t(`sent ${formatWhen(r.created_at, now, lang)}`, `انرسل ${formatWhen(r.created_at, now, lang)}`)}</span>
              </>
            }
            side={r.mine ? <ToneChip tone="green">{t("Taken by you", "أخذته انت")}</ToneChip> : <ToneChip tone="grey">{t("Nobody took it", "محد أخذه")}</ToneChip>}
            action={
              <Link href="/payments?tab=receipts" className={r.mine ? BUTTON_MAIN : BUTTON_QUIET}>
                <Check className="h-4 w-4" aria-hidden="true" />
                {t("Check", "افحص")}
              </Link>
            }
          />
        ))
      )}
    </WorkCard>
  );
}

/* ---------------------------------- ring ---------------------------------- */

const RING = 2 * Math.PI * 34;

function DayRing({ work, now }: { work: MyWork; now: Date }) {
  const t = useT();
  const { done, open, share } = dayProgress(work);
  const oldest = oldestWaiting(work);
  const clear = open === 0;
  let oldestLine: string;
  if (clear) oldestLine = t("Everything on your list is done.", "كل شي بقائمتك خلص.");
  else if (!oldest) oldestLine = t("Nothing is late.", "ماكو شي متأخر.");
  else if (oldest.kind === "call") oldestLine = t(`Oldest waiting: a call, ${lateWords(oldest.since, now, "en").toLowerCase()}`, `أقدم شي: اتصال، ${lateWords(oldest.since, now, "ar")}`);
  else oldestLine = t(`Oldest waiting: a chat, since ${formatTime(oldest.since)}`, `أقدم شي: محادثة من ${formatTime(oldest.since)}`);

  return (
    <section
      aria-label={t("Your day", "يومك")}
      className="rounded-[28px] bg-[#1E1E1E] p-5 text-white shadow-lg shadow-black/10"
    >
      <div className="flex items-center gap-4">
        <div className="relative h-[84px] w-[84px] shrink-0" role="img" aria-label={t(`${done} done, ${open} to go`, `${done} خلصت، ${open} باقي`)}>
          <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
            <circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="8" />
            <circle
              cx="40"
              cy="40"
              r="34"
              fill="none"
              stroke={clear ? "#6ee7b7" : "#7fe0a6"}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={RING}
              strokeDashoffset={RING * (1 - share)}
              className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-[17px] font-bold tabular-nums">
            <CountUp value={done} format={(n) => String(n)} />
            <span className="text-white/50">/{done + open}</span>
          </span>
        </div>
        <div className="min-w-0">
          <p className="text-[17px] font-semibold leading-snug">
            {clear ? t("All clear today", "اليوم كله خالص") : t(`${done} done, ${open} to go`, `${done} خلصت، ${open} باقي`)}
          </p>
          <p className="mt-1 text-[13px] text-white/65">{oldestLine}</p>
        </div>
      </div>
    </section>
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
          {items.map((item, i) => (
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

function teamLine(m: MyWorkTeamMember, lang: ConsoleLang): string {
  const parts: string[] = [];
  const ar = lang === "ar";
  if (m.calls) parts.push(ar ? `${m.calls} اتصال` : `${m.calls} call${m.calls === 1 ? "" : "s"}`);
  if (m.chats) parts.push(ar ? `${m.chats} محادثة` : `${m.chats} chat${m.chats === 1 ? "" : "s"}`);
  if (m.shops) parts.push(ar ? `${m.shops} متجر بمشكلة` : `${m.shops} shop${m.shops === 1 ? "" : "s"} in trouble`);
  if (m.receipts) parts.push(ar ? `${m.receipts} وصل` : `${m.receipts} receipt${m.receipts === 1 ? "" : "s"}`);
  if (parts.length === 0) return ar ? "ماكو شي ينتظر" : "Nothing waiting";
  return parts.join(" · ");
}

function TeamToday({
  team,
  personId,
  onPickPerson,
}: {
  team: MyWorkTeamMember[];
  personId: string;
  onPickPerson?: (id: string) => void;
}) {
  const t = useT();
  const lang = useConsoleLang();
  return (
    <section aria-label={t("Team today", "الفريق اليوم")} className="pastel-card p-5">
      <div className="mb-3 flex items-center gap-2">
        <Users className="h-4 w-4 text-foreground/60" aria-hidden="true" />
        <h2 className="text-[15px] font-semibold text-foreground">{t("Team today", "الفريق اليوم")}</h2>
      </div>
      <ul className="grid gap-1">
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
                <span className="block truncate text-[13px] text-foreground/60" title={teamLine(m, lang)}>{teamLine(m, lang)}</span>
              </span>
              <span className="shrink-0 text-[13px] tabular-nums text-foreground/60" title={t("Done today", "خلصت اليوم")}>
                <Headset className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
                {m.done}
              </span>
            </>
          );
          return (
            <li key={m.id}>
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
            </li>
          );
        })}
      </ul>
    </section>
  );
}
