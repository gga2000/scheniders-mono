"use client";

import { cn } from "@/lib/utils";
import { useSupportScoreboard } from "@/hooks/use-support-cases";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { SkeletonRows } from "@/components/shared/kit";
import { daysAr } from "@/lib/format";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { useConsoleLang, useT } from "@/lib/console-lang";
import {
  SCOREBOARD_DAYS,
  SUPPORT_NO_REASON_LABELS,
  SUPPORT_NO_REASON_LABELS_AR,
  SUPPORT_REASON_LABELS,
  SUPPORT_REASON_LABELS_AR,
  formatDuration,
  percentOf,
  type ScoreboardDays,
  type SupportScoreboard,
} from "@/lib/support";

const CARD = "rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]";

/** A wait such as "3 س 12 د" is laid out from its own first letter, so its parts keep their order. */
function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <NumberCell
      label={label}
      value={<span className="name-dir block whitespace-nowrap">{value}</span>}
      note={note && <span className="name-dir block">{note}</span>}
    />
  );
}

const pct = (value: number | null) => (value === null ? "–" : `${value}%`);

function Board({ board }: { board: SupportScoreboard }) {
  const t = useT();
  const lang = useConsoleLang();
  const ar = lang === "ar";
  const duration = (seconds: number | null) => formatDuration(seconds, lang);
  const rated = board.rated_yes + board.rated_no;
  const topReason = board.reasons[0]?.count ?? 0;

  return (
    <div className="space-y-4">
      <NumberStrip columns={3} label={t("Support numbers", "أرقام الدعم")}>
        <Tile
          label={t("Waiting on us now", "ينتظرونا هسه")}
          value={String(board.waiting_now)}
          note={
            board.waiting_now > 0
              ? t(`longest ${duration(board.oldest_wait_s)}`, `أطول انتظار ${duration(board.oldest_wait_s)}`)
              : t("nobody waiting", "محد ينتظر")
          }
        />
        <Tile
          label={t("Conversations", "المحادثات")}
          value={String(board.opened)}
          note={t(
            `${board.answered} answered · ${board.solved} solved${board.reached_out > 0 ? ` · we wrote first to ${board.reached_out}` : ""}`,
            `${board.answered} رديناها · ${board.solved} انحلت${board.reached_out > 0 ? ` · احنا كتبنا أول لـ ${board.reached_out}` : ""}`,
          )}
        />
        <Tile
          label={t("First reply, typical", "أول رد، عادةً")}
          value={duration(board.first_reply_median_s)}
          note={
            board.first_reply_p90_s === null
              ? undefined
              : t(`slowest 1 in 10: ${duration(board.first_reply_p90_s)}`, `الأبطأ 1 من 10: ${duration(board.first_reply_p90_s)}`)
          }
        />
        <Tile
          label={t("Answered within 5 min", "انرد عليها خلال 5 دقايق")}
          value={pct(percentOf(board.answered_within_5m, board.opened))}
          note={t(`${board.answered_within_5m} of ${board.opened}`, `${board.answered_within_5m} من ${board.opened}`)}
        />
        <Tile label={t("Time to solve, typical", "وقت الحل، عادةً")} value={duration(board.solve_median_s)} />
        <Tile
          label={t("Merchant said solved", "التاجر كال انحلت")}
          value={pct(percentOf(board.rated_yes, rated))}
          note={
            rated === 0
              ? t("no answers yet", "ماكو أجوبة بعد")
              : t(
                  `${board.rated_yes} yes · ${board.rated_no} no${board.reopened ? ` · ${board.reopened} reopened` : ""}`,
                  `${board.rated_yes} إي · ${board.rated_no} لا${board.reopened ? ` · ${board.reopened} انفتحت مرة ثانية` : ""}`,
                )
          }
        />
      </NumberStrip>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className={cn(CARD, "p-4")}>
          <h2 className="text-sm font-semibold text-foreground">{t("What merchants wrote about", "التجار شنو كتبوا عنه")}</h2>
          <p className="text-xs text-foreground-muted">
            {t("The reason picked when a conversation was solved.", "السبب اللي انختار من انحلت المحادثة.")}
          </p>
          {board.reasons.length === 0 ? (
            <p className="mt-6 text-center text-sm text-foreground/70">{t("No solved conversations in this window.", "ماكو محادثات انحلت بهاي المدة.")}</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {board.reasons.map((r) => (
                <li key={r.reason} className="grid grid-cols-[9rem_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
                  <span className="truncate text-foreground/80">{(ar ? SUPPORT_REASON_LABELS_AR : SUPPORT_REASON_LABELS)[r.reason]}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-foreground/5">
                    <span
                      className="block h-full rounded-full bg-foreground/70"
                      style={{ width: `${Math.max(4, (r.count / topReason) * 100)}%` }}
                    />
                  </span>
                  <span className="text-right font-semibold tabular-nums text-foreground">{r.count}</span>
                </li>
              ))}
            </ul>
          )}
          {board.no_reasons.length > 0 && (
            <div className="mt-4 border-t border-[var(--card-border)] pt-3">
              <h3 className="text-xs font-semibold text-foreground">{t("Why merchants said it was not solved", "ليش التجار كالوا ما انحلت")}</h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {board.no_reasons.map((r) => (
                  <span
                    key={r.reason}
                    className="inline-flex items-center gap-1.5 rounded-full bg-red-500/10 px-2.5 py-1 text-xs font-medium text-[var(--ink-red)]"
                  >
                    {(ar ? SUPPORT_NO_REASON_LABELS_AR : SUPPORT_NO_REASON_LABELS)[r.reason]}
                    <span className="font-semibold tabular-nums">{r.count}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className={cn(CARD, "p-4")}>
          <h2 className="text-sm font-semibold text-foreground">{t("Team", "الفريق")}</h2>
          <p className="text-xs text-foreground-muted">{t("By who took the conversation.", "حسب منو أخذ المحادثة.")}</p>
          {board.by_staff.length === 0 ? (
            <p className="mt-6 text-center text-sm text-foreground/70">{t("Nobody has taken a conversation in this window.", "محد أخذ محادثة بهاي المدة.")}</p>
          ) : (
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-foreground-muted">
                  <th className="pb-2 font-medium">{t("Name", "الاسم")}</th>
                  <th className="pb-2 text-right font-medium">{t("Solved", "انحلت")}</th>
                  <th className="pb-2 text-right font-medium">{t("Said yes", "كالوا إي")}</th>
                  <th className="pb-2 text-right font-medium">{t("Said no", "كالوا لا")}</th>
                </tr>
              </thead>
              <tbody>
                {board.by_staff.map((s) => (
                  <tr key={s.name} className="border-t border-[var(--card-border)]">
                    <td className="py-2 text-foreground"><bdi>{s.name}</bdi></td>
                    <td className="py-2 text-right tabular-nums">{s.solved}</td>
                    <td className="py-2 text-right tabular-nums text-[var(--ink-green)]">{s.rated_yes}</td>
                    <td className={cn("py-2 text-right tabular-nums", s.rated_no > 0 && "text-[var(--ink-red)]")}>{s.rated_no}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <p className="text-xs text-foreground/70">
        {t(
          `Counts conversations opened in the last ${board.days} days. First reply counts support hours, 9 AM to 12 AM Baghdad: a message sent at night starts at 9 AM. Time to solve is clock time. The demo store is left out.`,
          `يحسب المحادثات اللي انفتحت بآخر ${daysAr(board.days)}. أول رد ينحسب بساعات الدعم، من 9 الصبح لنص الليل بتوقيت بغداد: الرسالة اللي تجي بالليل تنحسب من 9 الصبح. وقت الحل بالساعة العادية. متجر الديمو ما محسوب.`,
        )}
      </p>
    </div>
  );
}

export function SupportScoreboardView({
  days,
  onDaysChange,
}: {
  days: ScoreboardDays;
  onDaysChange: (days: ScoreboardDays) => void;
}) {
  const t = useT();
  const board = useSupportScoreboard(days);

  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] p-1">
        {SCOREBOARD_DAYS.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => onDaysChange(d)}
            className={cn(
              "rounded-full px-3.5 py-1 text-xs font-semibold transition-colors",
              days === d ? "bg-foreground text-background" : "text-foreground-muted hover:text-foreground",
            )}
          >
            {t(`Last ${d} days`, `آخر ${daysAr(d)}`)}
          </button>
        ))}
      </div>
      {board.isError && !board.data ? (
        <LoadError
          what={t("the support scoreboard", "نتائج الدعم")}
          onRetry={() => void board.refetch()}
          retrying={board.isFetching}
          error={board.error}
        />
      ) : board.data ? (
        <>
          <StaleLine read={board} what={t("the support scoreboard", "نتائج الدعم")} />
          <Board board={board.data} />
        </>
      ) : (
        <div className="space-y-4">
          <SkeletonRows count={1} row="h-52" />
          <SkeletonRows count={1} row="h-64" />
        </div>
      )}
    </div>
  );
}
