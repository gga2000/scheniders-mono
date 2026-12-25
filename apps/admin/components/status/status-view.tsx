"use client";

import type { ReactNode } from "react";
import { Activity, Clock } from "lucide-react";
import { jobLine } from "@/components/shared/hourly-jobs-alert";
import { CountUp, EmptyState, HeroCell, HeroStrip, HourBars, LiveDot, PageHead, SlotLegend, type HeroNoteTone } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { SHOPS_AR, countAr, formatCount, formatTime, formatWhen, type ArabicCount } from "@/lib/format";
import type { JobProblem } from "@/lib/hourly-jobs";
import type { PageOpenSummary } from "@/lib/page-open-summary";
import { baghdadHour, factLine, partName } from "@/lib/system-status";
import { boardLead, openSince, partsInOrder, readDetail, slotLabels, type StatusAnswer } from "@/lib/system-status-board";
import { cn } from "@/lib/utils";
import { GatesPanel } from "./gates-panel";
import { PartRow, partRowId, ROW_GRID, type RowHelp } from "./part-row";
import { AlertsPanel, IncidentsPanel, PageOpensPanel, type TestAlertTools } from "./status-panels";
import { WatchPanel, type SwitchTools } from "./watch-panel";

const PARTS_AR: ArabicCount = { one: "جزء", two: "جزئين", few: "أجزاء" };

/** What only a super admin gets on the page. */
export interface StatusAdminTools {
  switchPart: SwitchTools;
  testAlert: TestAlertTools;
  /** summary is null while the counts load. */
  pageOpens: { summary: PageOpenSummary | null; failed: boolean };
}

/** The big lead sentence's dot: red when a part is down, amber for a look or a stopped check, green when all run. */
function LeadDot({ tone }: { tone: "red" | "amber" | "green" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block h-3.5 w-3.5 shrink-0 rounded-full",
        tone === "red" ? "bg-red-400" : tone === "amber" ? "bg-amber-300" : "bg-emerald-400",
      )}
    />
  );
}

/** The time over a day's bars, "12 h" on the bar in the middle: over their column on a wide card, over all the cards on a phone. */
function DayScale({ className }: { className?: string }) {
  const t = useT();
  return (
    <span className={cn("grid grid-cols-[1fr_auto_1fr] text-xs text-foreground/70", className)} aria-hidden="true">
      <span className="name-dir text-left">{t("24 h ago", "قبل 24 ساعة")}</span>
      <span className="name-dir">{t("12 h", "12 ساعة")}</span>
      <span className="text-right">{t("now", "هسه")}</span>
    </span>
  );
}

/**
 * «System status» (build plan package 1, screen 1). The dark band answers
 * "does anything need me" first; below it one row per part with its last 24
 * hours as 96 bars, so a red stretch reads at a glance; at the side what
 * happened lately and who hears about it. Drawn from data only, so the
 * Previews page draws it with invented numbers.
 */
export function StatusView({
  answer,
  nowMs,
  jobs = [],
  admin,
  langSwitch,
}: {
  answer: StatusAnswer;
  nowMs: number;
  /** What the bell knows of the stopped jobs: which, since when and what each said. */
  jobs?: readonly JobProblem[];
  admin?: StatusAdminTools;
  /** The عربي / EN switch, drawn at the top right. */
  langSwitch?: ReactNode;
}) {
  const lang = useConsoleLang();
  const t = useT();
  const ar = lang === "ar";
  const { board, orders } = answer;
  const lead = boardLead(board, nowMs);
  const labels = slotLabels(nowMs, lang);
  const parts = partsInOrder(board);
  const hour = baghdadHour(nowMs);
  const help: RowHelp = {
    superAdmin: admin !== undefined,
    demoStore: answer.demo_store,
    jobLines: jobs.map((job) => jobLine(job, new Date(nowMs), lang)),
  };

  // The lead: the job stopped beats everything, then red, then amber.
  let leadTone: "red" | "amber" | "green" = "green";
  let leadText: string;
  let leadNote: ReactNode;
  let leadNoteTone: HeroNoteTone = "plain";
  const firstDown = lead.down[0];
  if (lead.never) {
    leadTone = "amber";
    leadText = t("Waiting for the first check", "ننتظر أول فحص");
    leadNote = t("It runs every 5 minutes.", "يشتغل كل 5 دقايق.");
  } else if (lead.stale && board.checked_at) {
    leadTone = "amber";
    leadText = t("The checks stopped", "الفحص وكف");
    leadNote = t(`Last check at ${formatTime(board.checked_at)}. What is below may be old.`, `آخر فحص ${formatTime(board.checked_at)}. اللي جوه ممكن يكون قديم.`);
    leadNoteTone = "bad";
  } else if (firstDown) {
    leadTone = "red";
    leadText =
      lead.down.length === 1 ? t("1 part needs you", "جزء واحد يحتاجك") : t(`${lead.down.length} parts need you`, `${countAr(lead.down.length, PARTS_AR)} تحتاجك`);
    if (lead.down.length === 1) {
      const detail = readDetail(firstDown.detail);
      const since = openSince(board, firstDown.part);
      const what = detail ? factLine(detail, lang, nowMs) : firstDown.fact;
      leadNote = `${partName(firstDown.part, lang)}: ${what}${since ? (ar ? `، من ${formatTime(since)}` : `, since ${formatTime(since)}`) : ""}`;
    } else {
      // Each one named, with when it stopped; a press goes to its row.
      leadNote = (
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          {lead.down.map(({ part }) => {
            const since = openSince(board, part);
            return (
              <a key={part} href={`#${partRowId(part)}`} className="underline decoration-rose-300/40 underline-offset-2 hover:decoration-rose-300">
                {partName(part, lang)}
                {since && (ar ? ` من ${formatTime(since)}` : ` since ${formatTime(since)}`)}
              </a>
            );
          })}
        </span>
      );
    }
    leadNoteTone = "bad";
    if (lead.warn.length > 0) {
      leadNote = (
        <>
          {leadNote}
          <span className="block text-white/60">
            {lead.warn.length === 1
              ? t("1 more needs a look", "وجزء ثاني يحتاج نظرة")
              : t(`${lead.warn.length} more need a look`, `و${countAr(lead.warn.length, PARTS_AR)} ثانية تحتاج نظرة`)}
          </span>
        </>
      );
    }
  } else if (lead.warn.length > 0) {
    leadTone = "amber";
    leadText = t("All parts running", "كل الأجزاء شغالة");
    leadNote =
      lead.warn.length === 1
        ? t(`${partName(lead.warn[0]?.part ?? "orders", "en")} needs a look.`, `${partName(lead.warn[0]?.part ?? "orders", "ar")} يحتاج نظرة.`)
        : t(`${lead.warn.length} parts need a look.`, `${countAr(lead.warn.length, PARTS_AR)} تحتاج نظرة.`);
  } else {
    leadText = t("All parts running", "كل الأجزاء شغالة");
    leadNote = t("Nothing needs you.", "ماكو شي يحتاجك.");
    leadNoteTone = "good";
  }

  // Orders, last hour against the usual for this hour of the week.
  const usual = orders.usual_hour;
  let hourNote: string;
  let hourTone: HeroNoteTone = "plain";
  if (usual < 0.5) hourNote = t("a quiet hour, usually", "عادةً ساعة هادية");
  else if (orders.last_hour >= usual * 0.6) {
    hourNote = t("normal for this hour", "طبيعي لهالساعة");
    hourTone = "good";
  } else hourNote = t(`usually about ${formatCount(usual)}`, `عادةً حوالي ${formatCount(usual)}`);

  const lastOrderMin = orders.last_order_at === null ? null : Math.max(0, Math.floor((nowMs - Date.parse(orders.last_order_at)) / 60_000));
  // The number big, "ago" below: "4 دقايق" over "مضت، بكل المتاجر".
  const lastOrderValue =
    orders.last_order_at === null || lastOrderMin === null
      ? "—"
      : ar
        ? formatWhen(orders.last_order_at, new Date(nowMs), "ar").replace(/^قبل /, "")
        : lastOrderMin < 60
          ? `${lastOrderMin} min`
          : lastOrderMin < 24 * 60
            ? `${Math.floor(lastOrderMin / 60)} h`
            : `${Math.floor(lastOrderMin / 1440)} d`;

  return (
    <div className="@container space-y-5" lang={lang}>
      <PageHead
        title={t("System status", "حالة النظام")}
        note={
          <span className="inline-flex items-center gap-2">
            {/* Green only while all is well: beside a red band a green dot said the opposite. */}
            {lead.stale || lead.never ? (
              <LiveDot tone="amber" />
            ) : lead.down.length + lead.warn.length > 0 ? (
              <Clock className="h-3.5 w-3.5 shrink-0 text-foreground/60" aria-hidden="true" />
            ) : (
              <LiveDot />
            )}
            {board.checked_at
              ? t(`Checked at ${formatTime(board.checked_at)} · checks itself every 5 minutes`, `انفحص ${formatTime(board.checked_at)} · يفحص نفسه كل 5 دقايق`)
              : t("Checks itself every 5 minutes", "يفحص نفسه كل 5 دقايق")}
          </span>
        }
      >
        {langSwitch}
      </PageHead>

      <HeroStrip label={t("Right now", "هسه")}>
        <HeroCell label={t("Right now", "هسه")} wide note={leadNote} noteTone={leadNoteTone}>
          <div className="mt-1 flex items-center gap-3 text-[28px] font-semibold leading-tight">
            <LeadDot tone={leadTone} />
            <span className="truncate" title={leadText}>
              {leadText}
            </span>
          </div>
        </HeroCell>
        <HeroCell
          label={t("Orders, last hour", "طلبات آخر ساعة")}
          value={<CountUp value={orders.last_hour} format={formatCount} />}
          valueTitle={formatCount(orders.last_hour)}
          note={hourNote}
          noteTone={hourTone}
        />
        <HeroCell
          label={t("Last order", "آخر طلب")}
          value={lastOrderValue}
          note={lastOrderMin === null ? t("none in 29 days", "ماكو بـ 29 يوم") : t("ago, all shops", "مضت، بكل المتاجر")}
        />
        <HeroCell
          label={t("Orders today", "طلبات اليوم")}
          value={<CountUp value={orders.today} format={formatCount} />}
          valueTitle={formatCount(orders.today)}
          note={orders.shops_today === 1 ? t("in 1 shop", "بمتجر واحد") : t(`in ${orders.shops_today} shops`, `بـ ${countAr(orders.shops_today, SHOPS_AR)}`)}
        >
          <div className="mt-2">
            <HourBars
              values={orders.by_hour}
              currentHour={hour}
              onDark
              hours
              height={30}
              summary={t(`Orders today by hour, ${orders.today} in all`, `طلبات اليوم حسب الساعة، ${orders.today} بالمجموع`)}
            />
          </div>
        </HeroCell>
        <HeroCell
          label={t("This month", "هالشهر")}
          value={board.month_up_pct === null ? "—" : `${board.month_up_pct.toFixed(1)}%`}
          note={t("of checks were fine", "من الفحوصات بلا عطل")}
        />
      </HeroStrip>

      {lead.never ? (
        <div className="pastel-card">
          <EmptyState icon={Activity} title={t("The first check has not run yet", "أول فحص بعده ما اشتغل")}>
            {t(
              "Every 5 minutes the app checks orders, store pages, Prime, the hourly jobs, its own lists, receipts, phone alerts and WhatsApp. The first rows appear here then.",
              "كل 5 دقايق التطبيق يفحص الطلبات وصفحات المتاجر وبرايم وشغل كل ساعة وقوائمه والوصولات وتنبيهات الموبايل والواتساب. أول الصفوف تطلع هنا بعدها.",
            )}
          </EmptyState>
        </div>
      ) : null}

      <div className="grid gap-5 @min-[1180px]:grid-cols-[minmax(0,1fr)_320px] @min-[1180px]:grid-rows-[auto_1fr]">
        <section aria-label={t("Parts", "الأجزاء")} className="min-w-0 space-y-2">
          <div className="@container">
            <DayScale className="pl-[22px] pr-3 @min-[780px]:hidden" />
            <div className={cn(ROW_GRID, "hidden pl-[26px] pr-4 text-xs text-foreground/70 @min-[780px]:grid")} aria-hidden="true">
              <span />
              <span>{t("Part", "الجزء")}</span>
              <DayScale />
              <span>{t("State", "الحالة")}</span>
              <span />
            </div>
          </div>
          <ul className="space-y-2">
            {parts.map(({ part, row }) => (
              <PartRow key={part} part={part} row={row} labels={labels} nowMs={nowMs} help={help} />
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 pt-1">
            <p className="text-xs text-foreground/70">{t("Each bar is 15 minutes:", "كل خط 15 دقيقة:")}</p>
            <SlotLegend lang={lang} />
          </div>
        </section>

        {/* Under the parts: two columns that fill by height. On a wide screen the alerts
            stand beside the parts, and the two cards about building go under them. */}
        <div className="gap-4 @min-[720px]:columns-2 @min-[1180px]:contents @max-[1180px]:[&>*>*]:mb-4 @max-[1180px]:[&>*>*]:break-inside-avoid">
          <aside className="contents @min-[1180px]:col-start-2 @min-[1180px]:row-span-2 @min-[1180px]:row-start-1 @min-[1180px]:grid @min-[1180px]:content-start @min-[1180px]:gap-4">
            <IncidentsPanel incidents={board.incidents} nowMs={nowMs} />
            <AlertsPanel test={admin?.testAlert} />
            <WatchPanel off={board.off} nowMs={nowMs} tools={admin?.switchPart} />
          </aside>
          <div className="contents @min-[1180px]:grid @min-[1180px]:grid-cols-2 @min-[1180px]:items-start @min-[1180px]:gap-4">
            <GatesPanel counts={answer.gates} nowMs={nowMs} />
            {admin && <PageOpensPanel summary={admin.pageOpens.summary} failed={admin.pageOpens.failed} />}
          </div>
        </div>
      </div>
    </div>
  );
}
