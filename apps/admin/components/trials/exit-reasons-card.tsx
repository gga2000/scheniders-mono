"use client";

import { DoorOpen } from "lucide-react";
import { EmptyState, Panel } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { ORDERS_AR, countAr, formatDay, formatMonth } from "@/lib/format";
import { EXIT_REASON_LABEL, reasonBars, type TrialNumbers } from "@/lib/trial-numbers";
import { ExitReasonPicker } from "./exit-reason-picker";

/**
 * Why shops left this month (idea 3): one bar per reason staff picked after
 * the call, and under it the shops whose trial ended unpaid a week ago or
 * more with no reason yet, each with the picker.
 */
export function ExitReasonsCard({ numbers, canMarkLeft, now }: { numbers: TrialNumbers; canMarkLeft: boolean; now: Date }) {
  const t = useT();
  const lang = useConsoleLang();
  const bars = reasonBars(numbers.reasons);
  const top = Math.max(1, ...bars.map((b) => b.count));
  const waiting = numbers.needs_reason.slice(0, 5);
  return (
    <Panel
      title={t(`Why they left, ${formatMonth(numbers.month, false, lang)}`, `ليش طلعوا، ${formatMonth(numbers.month, false, lang)}`)}
      aside={<span className="text-[13px] text-foreground/60">{t("picked by staff after the call", "يختاره الفريق بعد المكالمة")}</span>}
    >
      {bars.length === 0 ? (
        <EmptyState icon={DoorOpen} title={t("No reasons yet this month", "ماكو أسباب هالشهر بعد")}>
          {t(
            "When a trial ends unpaid, staff ask why on the call and pick it here. The reasons show as bars.",
            "لما تخلص تجربة وما يدفع، الفريق يسأله بالمكالمة ويختار السبب هنا. الأسباب تطلع كأعمدة.",
          )}
        </EmptyState>
      ) : (
        <ul className="space-y-2.5">
          {bars.map((bar) => (
            <li key={bar.reason} className="flex items-center gap-3">
              <span className="w-[140px] shrink-0 truncate text-[13px] text-foreground/80" title={EXIT_REASON_LABEL[bar.reason][lang]}>
                {EXIT_REASON_LABEL[bar.reason][lang]}
              </span>
              <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-foreground/[0.06]">
                <span
                  className="block h-full rounded-full bg-foreground/70"
                  style={{ width: `${(bar.count / top) * 100}%` }}
                />
              </span>
              <span className="w-6 text-right text-[13px] font-bold tabular-nums text-foreground">{bar.count}</span>
            </li>
          ))}
        </ul>
      )}

      {numbers.needs_reason.length > 0 && (
        <div className="mt-4 border-t border-[var(--card-border)] pt-3">
          <p className="text-[13px] font-semibold text-[var(--ink-amber)]">
            {t(
              `${numbers.needs_reason.length} ended a week ago or more with no reason`,
              `${numbers.needs_reason.length} خلصت تجربتهم من أسبوع أو أكثر وماكو سبب`,
            )}
          </p>
          <ul className="mt-2 space-y-1.5">
            {waiting.map((shop) => {
              const name = shop.name?.trim() || `#${shop.display_id}`;
              return (
                <li key={shop.tenant_id} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="name-dir block truncate text-[13px] font-semibold text-foreground" title={name}>
                      {name}
                    </span>
                    <span className="name-dir block text-[13px] text-foreground/60">
                      {t(`Ended ${formatDay(shop.trial_ended_at, now)}`, `خلصت ${formatDay(shop.trial_ended_at, now, "ar")}`)}
                      {" · "}
                      {t(`${shop.orders} order${shop.orders === 1 ? "" : "s"}`, countAr(shop.orders, ORDERS_AR))}
                    </span>
                  </span>
                  {canMarkLeft && <ExitReasonPicker tenantId={shop.tenant_id} shopName={name} current={null} compact />}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Panel>
  );
}
