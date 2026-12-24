"use client";

import { cn } from "@/lib/utils";
import type { MerchantDetail } from "@/hooks/use-merchant-detail";
import { usageMonthNow } from "@/lib/usage-month";
import { formatCount, formatMonth } from "@/lib/format";
import { useConsoleLang, useT } from "@/lib/console-lang";

interface UsageTabProps {
  usage: MerchantDetail["usage"];
  planLimits: MerchantDetail["planLimits"];
  /** In the shop window the real count is on the Orders tab, not above. */
  inWindow?: boolean;
}

/**
 * The plan's own order counter (`usage_tracking.orders_count`), this month
 * against what the plan allows, then month by month. It is not the shop's
 * orders: the merchant app adds one when an order is entered there (and for a
 * replacement), never takes one off when an order is removed, and starts again
 * at each renewal. So the tab says so and points to "Orders, all time" for the
 * real count. `orders_charged` always holds the same number and
 * `team_members_count` is set once at sign-up, so neither is shown: the Team
 * tab counts the team.
 */
export function UsageTab({ usage, planLimits, inWindow = false }: UsageTabProps) {
  const sorted = [...usage].sort((a, b) => b.year - a.year || b.month - a.month);
  const now = usageMonthNow();
  const current = sorted.find((row) => row.year === now.year && row.month === now.month);
  const used = current?.orders_count ?? 0;
  const allowed = planLimits && planLimits.max_orders_per_month > 0 ? planLimits.max_orders_per_month : null;
  const share = allowed ? Math.min(1, used / allowed) : 0;
  const lang = useConsoleLang();
  const t = useT();

  return (
    <div className="space-y-4">
      <section className="pastel-card p-5" aria-label={t("Orders this month", "طلبات هالشهر")}>
        <p className="text-[13px] text-foreground/70">{t("Orders counted for the plan this month", "الطلبات اللي انحسبت على الباقة هالشهر")}</p>
        <p className="mt-1 text-[22px] font-semibold tabular-nums text-foreground">
          {formatCount(used)}
          {allowed !== null && (
            <span className="text-[15px] font-normal text-foreground/70">
              {t(` of ${formatCount(allowed)} the plan allows`, ` من ${formatCount(allowed)} تسمح بيها الباقة`)}
            </span>
          )}
        </p>
        {allowed !== null && (
          <div className="mt-3 h-1.5 rounded-full bg-foreground/[0.08]" aria-hidden>
            <div
              className={cn(
                "h-1.5 rounded-full",
                share >= 1 ? "bg-rose-600" : share >= 0.8 ? "bg-amber-500" : "bg-foreground/50",
              )}
              style={{ width: `${Math.max(share > 0 ? 2 : 0, share * 100)}%` }}
            />
          </div>
        )}
        <p className="mt-2 text-[13px] text-foreground/70">
          {t(
            "The plan's own counter, not the shop's orders: it counts an order when it is entered, keeps it if the order is removed, and starts again at each renewal.",
            "هذا عدّاد الباقة نفسها، مو طلبات المتجر: يحسب الطلب أول ما ينضاف، ويبقى يحسبه حتى لو انحذف الطلب، ويرجع يبدي من الصفر بكل تجديد.",
          )}{" "}
          {inWindow
            ? t("The shop's real orders are on the Orders tab.", "طلبات المتجر الحقيقية بتبويب \u201cالطلبات\u201d.")
            : t("The shop's real orders are in \u201cOrders, all time\u201d above.", "طلبات المتجر الحقيقية موجودة فوق بـ\u201cالطلبات، من البداية\u201d.")}
          {allowed === null && t(" This plan has no order limit.", " هاي الباقة ما بيها حد للطلبات.")}
        </p>
      </section>

      <section className="pastel-card p-5" aria-label={t("Month by month", "شهر بشهر")}>
        <h2 className="mb-2 text-[13px] font-semibold text-foreground/70">{t("Month by month", "شهر بشهر")}</h2>
        {sorted.length === 0 ? (
          <p className="py-4 text-[13px] text-foreground/70">{t("Nothing counted for the plan yet.", "ماكو شي انحسب على الباقة بعد.")}</p>
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr className="text-[13px] text-foreground/70">
                <th className="py-2 font-medium">{t("Month", "الشهر")}</th>
                <th className="py-2 text-right font-medium">{t("Counted for the plan", "انحسب على الباقة")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--card-border)]">
              {sorted.map((row) => (
                <tr key={`${row.year}-${row.month}`} className="text-[15px] tabular-nums text-foreground">
                  <td className="py-2.5">
                    {formatMonth(`${row.year}-${row.month}`, true, lang)}
                    {row === current && <span className="text-[13px] text-foreground/70"> · {t("now", "هسه")}</span>}
                  </td>
                  <td className="py-2.5 text-right">{formatCount(row.orders_count ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
