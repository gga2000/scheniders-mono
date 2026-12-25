"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ChevronLeft, ChevronRight, Scale } from "lucide-react";
import { cn } from "@/lib/utils";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { addDays, dayOf } from "@/lib/baghdad-day";
import { countAr, daysAr, type ArabicCount, formatCount, formatDateKey, formatIQD, formatTime } from "@/lib/format";
import { moneyFaults } from "@/lib/money-check";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { MONEY_IN_DAY_KEY, MONEY_SOURCE_LABELS, MONEY_SOURCE_LABELS_AR, moneyInDaySchema, sourceRows, type MoneyInDay } from "@/lib/money-in-day";
import { CloseDay } from "@/components/payments/close-day";
import { BillingCheckAlert, useBillingCheck } from "@/components/shared/billing-check-alert";
import { SkeletonRows } from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { PartReadLine, StaleLine } from "@/components/shared/stale-line";

const GIFTS_AR: ArabicCount = { one: "هدية", two: "هديتين", few: "هدايا" };
const PROBLEMS_AR: ArabicCount = { one: "مشكلة", two: "مشكلتين", few: "مشاكل" };

/**
 * Today (money desk r1): money in for one Baghdad day, to close it against
 * the Qi and Zain apps: by how it came, by staff person, receipts refused,
 * credit above receipts, free days given (never money in), receipts still
 * waiting, and the money check. Previous and Next walk the days; today is
 * read again each minute.
 */
export function TodayTab() {
  const t = useT();
  // null is today, as the database counts it; a past day is its key.
  const [day, setDay] = useState<string | null>(null);
  const read = useQuery({
    queryKey: [...MONEY_IN_DAY_KEY, day ?? "today"],
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch(`/api/money-desk/today${day ? `?day=${day}` : ""}`), "the day's money");
      return moneyInDaySchema.parse(await res.json());
    },
    refetchInterval: day === null ? pollEvery(60_000) : false,
  });
  const { data, error, isLoading, isError, isFetching, refetch } = read;
  const walk = (from: MoneyInDay, by: number) => {
    const next = addDays(from.day, by);
    setDay(next >= from.today ? null : next);
  };

  return (
    <div data-testid="today-tab" className="space-y-4">
      <StaleLine read={read} what={t("the day's money", "فلوس اليوم")} />
      {isError && !data ? (
        <LoadError compact what={t("the day's money", "فلوس اليوم")} onRetry={() => refetch()} retrying={isFetching} error={error} />
      ) : isLoading || !data ? (
        <DaySkeleton />
      ) : (
        <Day data={data} onWalk={(by) => walk(data, by)} />
      )}
      <CloseDay day={day} onPickDay={(picked) => setDay(picked === dayOf(Date.now()) ? null : picked)} />
      <MoneyCheckLine />
    </div>
  );
}

/** The day's shape while it is read: the day's name, its two cards, then the people. */
function DaySkeleton() {
  return (
    <div className="space-y-4">
      <SkeletonRows count={1} row="h-9 max-w-sm" />
      <div className="grid gap-4 lg:grid-cols-2">
        <SkeletonRows count={1} row="h-64" />
        <SkeletonRows count={1} row="h-64" />
      </div>
      <SkeletonRows count={1} row="h-48" />
    </div>
  );
}

function Day({ data, onWalk }: { data: MoneyInDay; onWalk: (by: number) => void }) {
  const t = useT();
  const lang = useConsoleLang();
  const ar = lang === "ar";
  const isToday = data.day === data.today;
  const dayCount = (n: number) => (ar ? daysAr(n) : `${formatCount(n)} ${n === 1 ? "day" : "days"}`);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onWalk(-1)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--card-border)] px-2.5 py-1.5 text-[13px] font-semibold text-foreground hover:bg-foreground/5"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            {t("Previous", "اللي قبله")}
          </button>
          <h2 className="min-w-[9rem] text-center text-[15px] font-semibold text-foreground" data-testid="today-day">
            {isToday
              ? t(`Today, ${formatDateKey(data.day, false)}`, `اليوم، ${formatDateKey(data.day, false, "ar")}`)
              : formatDateKey(data.day, true, lang)}
          </h2>
          <button
            type="button"
            onClick={() => onWalk(1)}
            disabled={isToday}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--card-border)] px-2.5 py-1.5 text-[13px] font-semibold text-foreground hover:bg-foreground/5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t("Next", "اللي بعده")}
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <p className="text-[13px] text-foreground/70">
          {t(
            "What staff added this Baghdad day, midnight to midnight. Match it with Qi and Zain Cash below.",
            "اللي ضافه الموظفين بهذا اليوم، من نص الليل لنص الليل. المطابقة ويا Qi و Zain Cash جوه.",
          )}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="pastel-card p-4" aria-label={t("Money in", "الفلوس اللي دخلت")}>
          <p className="text-[13px] text-foreground/70">{t("Money in", "الفلوس اللي دخلت")}</p>
          <p className="text-[28px] font-semibold tabular-nums text-foreground" data-testid="today-total">
            {formatIQD(data.total_iqd)}
          </p>
          <table className="mt-3 w-full text-sm" data-testid="today-sources">
            <tbody>
              {sourceRows(data).map((row) => (
                <tr key={row.source} className="border-t border-[var(--card-border)]">
                  <td className="py-2 text-foreground">{(ar ? MONEY_SOURCE_LABELS_AR : MONEY_SOURCE_LABELS)[row.source]}</td>
                  <td className="py-2 text-right tabular-nums text-foreground/70">{formatCount(row.count)}</td>
                  <td className="py-2 text-right font-semibold tabular-nums">{formatIQD(row.iqd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.qi_test_reversed_iqd > 0 && (
            <p className="mt-2 text-xs text-foreground/70">
              {t(
                `Qi test payments taken back this day: ${formatIQD(data.qi_test_reversed_iqd)}, left out of the total.`,
                `دفعات Qi التجريبية اللي رجعت هذا اليوم: ${formatIQD(data.qi_test_reversed_iqd)}، ما محسوبة بالمجموع.`,
              )}
            </p>
          )}
          {data.taken_back_iqd > 0 && (
            <p className="mt-2 text-xs text-foreground/70">
              {t(
                `Top-ups staff took back this day: ${formatIQD(data.taken_back_iqd)}, left out of the total.`,
                `شحن رجّعه الموظفين هذا اليوم: ${formatIQD(data.taken_back_iqd)}، ما محسوب بالمجموع.`,
              )}
            </p>
          )}
        </section>

        <section className="pastel-card p-4" aria-label={t("The rest of the day", "باقي اليوم")}>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm" data-testid="today-facts">
            <dt className="text-foreground">{t("Receipts refused", "وصولات انرفضت")}</dt>
            <dd className="text-right font-semibold tabular-nums">{formatCount(data.refused_count)}</dd>
            <dt className="text-foreground">{t("Credited above receipts", "انضاف أكثر من الوصولات")}</dt>
            <dd className="text-right font-semibold tabular-nums">{formatIQD(data.above_receipt_iqd)}</dd>
            <dt className="text-foreground">{t("Given away: free days", "انطت ببلاش: أيام مجانية")}</dt>
            <dd className="text-right font-semibold tabular-nums">
              <bdi className="block">{dayCount(data.gifts.days)}</bdi>
              {data.gifts.count > 0 && (
                <bdi className="block text-xs font-normal text-foreground/70">
                  {ar ? `بـ ${countAr(data.gifts.count, GIFTS_AR)}` : `in ${formatCount(data.gifts.count)} ${data.gifts.count === 1 ? "gift" : "gifts"}`}
                </bdi>
              )}
            </dd>
            <dt className="text-foreground">{t("Given away: worth", "انطت ببلاش: تسوى")}</dt>
            <dd className="text-right font-semibold tabular-nums">{formatIQD(data.gifts.worth_iqd)}</dd>
            <dt className="text-foreground">{t("Receipts waiting now", "وصولات تنتظر هسه")}</dt>
            <dd className={cn("text-right font-semibold tabular-nums", data.waiting_now > 0 && "text-[var(--ink-amber)]")}>
              {formatCount(data.waiting_now)}
            </dd>
          </dl>
          <p className="mt-3 text-xs text-foreground/70">
            {t(
              "Free days and credit above a receipt are given away, never money in. Receipts waiting are counted now, not for the day.",
              "الأيام المجانية والزيادة فوق الوصل تنطى ببلاش، مو فلوس داخلة. الوصولات اللي تنتظر تنحسب هسه، مو لهذا اليوم.",
            )}
          </p>
        </section>
      </div>

      <section className="pastel-card p-4" aria-label={t("By person", "حسب الشخص")}>
        <h3 className="text-[15px] font-semibold text-foreground">{t("By person", "حسب الشخص")}</h3>
        {data.by_staff.length === 0 ? (
          <p className="mt-2 text-[13px] text-foreground/70">
            {t(
              "No one on the team added money, refused a receipt or gave free days this day.",
              "محد من الفريق ضاف فلوس، أو رفض وصل، أو انطى أيام مجانية هذا اليوم.",
            )}
          </p>
        ) : (
          <table className="mt-3 w-full text-sm" data-testid="today-by-staff">
            <thead>
              <tr className="text-left text-[13px] text-foreground/70">
                <th className="pb-2 font-semibold">{t("Name", "الاسم")}</th>
                <th className="pb-2 text-right font-semibold">{t("Receipts", "الوصولات")}</th>
                <th className="pb-2 text-right font-semibold">{t("Added by hand", "انضاف باليد")}</th>
                <th className="pb-2 text-right font-semibold">{t("Refused", "انرفض")}</th>
                <th className="pb-2 text-right font-semibold">{t("Free days given", "أيام مجانية انطت")}</th>
              </tr>
            </thead>
            <tbody>
              {data.by_staff.map((person) => (
                <tr key={person.admin_user_id} className="align-top border-t border-[var(--card-border)]">
                  <td className="py-2 text-foreground"><bdi>{person.name}</bdi></td>
                  <td className="py-2 text-right tabular-nums">
                    <bdi className="block">{formatCount(person.receipts_count)}</bdi>
                    <bdi className="block text-foreground/70">{formatIQD(person.receipts_iqd)}</bdi>
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    <bdi className="block">{formatCount(person.by_hand_count)}</bdi>
                    <bdi className="block text-foreground/70">{formatIQD(person.by_hand_iqd)}</bdi>
                  </td>
                  <td className="py-2 text-right tabular-nums">{formatCount(person.refused_count)}</td>
                  <td className="py-2 text-right tabular-nums">
                    <bdi className="block">{dayCount(person.gift_days)}</bdi>
                    <bdi className="block text-foreground/70">{formatIQD(person.gift_worth_iqd)}</bdi>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

/**
 * The money check, as the bell reads it (useBillingCheck, the same read): how
 * many problems it finds now, with the bell's own row when it finds any.
 */
function MoneyCheckLine() {
  const t = useT();
  const read = useBillingCheck();
  const problems = read.data ? moneyFaults(read.data.moneyIssues).length : null;
  return (
    <section className="space-y-2" data-testid="today-money-check">
      <PartReadLine read={read} what={t("the money check", "فحص الفلوس")} />
      {problems === null ? (
        !read.isLoadingError && <p className="text-[13px] text-foreground/70">{t("Money check: reading...", "فحص الفلوس: دا نقرا...")}</p>
      ) : problems === 0 ? (
        <p className="flex items-center gap-1.5 text-[13px] text-[var(--ink-green)]">
          <CheckCircle2 className="h-4 w-4" aria-hidden />
          {t("Money check: 0 problems", "فحص الفلوس: ماكو مشاكل")}
        </p>
      ) : (
        <>
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--ink-red)]">
            <Scale className="h-4 w-4" aria-hidden />
            {t(`Money check: ${problems} ${problems === 1 ? "problem" : "problems"}`, `فحص الفلوس: ${countAr(problems, PROBLEMS_AR)}`)}
          </p>
          {read.data && (
            <div className="pastel-card overflow-hidden p-0">
              <BillingCheckAlert check={{ trialsNotBilled: [], renewalsMissed: [], moneyIssues: read.data.moneyIssues }} />
            </div>
          )}
        </>
      )}
      {read.data && (
        <p className="text-xs text-foreground/70" data-testid="today-money-check-run">
          {t(
            `Checked at ${formatTime(read.dataUpdatedAt)}. It checks fees, months, wallets, messages, transfers and gifts, every hour as well.`,
            `انفحص الساعة ${formatTime(read.dataUpdatedAt)}. يفحص الأجور، والأشهر، والمحافظ، والرسائل، والتحويلات، والهدايا، كل ساعة هم.`,
          )}
        </p>
      )}
    </section>
  );
}
