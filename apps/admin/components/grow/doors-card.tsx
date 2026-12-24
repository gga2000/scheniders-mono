import { DoorOpen, Lightbulb } from "lucide-react";
import { EmptyState, Panel } from "@/components/shared/kit";
import { useT } from "@/lib/console-lang";
import { formatCount } from "@/lib/format";
import { doorInsight, doorName, type DoorRow } from "@/lib/grow";
import { cn } from "@/lib/utils";

/**
 * Where shops come from (build plan idea 21): one bar per signup door with
 * the shops, the share that ever paid, and average orders. Shops from before
 * the door was kept read "unknown". The signup form does not change: the
 * door is read from the link the owner came by.
 */
export function DoorsCard({ doors }: { doors: readonly DoorRow[] }) {
  const t = useT();
  const most = Math.max(1, ...doors.map((d) => d.shops));
  const insight = doorInsight(doors, t);

  return (
    <Panel title={t("Where shops come from", "منين تجي المتاجر")} aside={<DoorOpen className="h-4 w-4 text-foreground/70" aria-hidden />}>
      {doors.length === 0 ? (
        <EmptyState icon={DoorOpen} title={t("No shops yet", "ماكو متاجر بعد")} />
      ) : (
        <>
          <div className="mb-2 grid grid-cols-[minmax(0,1fr)_64px_64px_64px] gap-3 px-1 text-[13px] text-foreground/70">
            <span />
            <span className="text-right">{t("Shops", "متاجر")}</span>
            <span className="text-right">{t("Paid", "دفعوا")}</span>
            <span className="text-right">{t("Orders", "طلبات")}</span>
          </div>
          <ul className="space-y-3">
            {doors.map((d) => {
              const paidShare = d.shops ? d.paid / d.shops : 0;
              const unknown = d.door === "unknown";
              return (
                <li key={d.door} className="grid grid-cols-[minmax(0,1fr)_64px_64px_64px] items-center gap-3 px-1">
                  <div className="min-w-0">
                    <p className="mb-1.5 flex flex-wrap items-baseline gap-x-2">
                      <span className={cn("name-dir", "text-[14px] font-semibold", unknown && "text-foreground/70")}>
                        {doorName(d.door, t)}
                      </span>
                      {d.details.map((x) => (
                        <span key={x.detail} className="text-[13px] text-foreground/70" dir="ltr">
                          {x.detail} {x.shops}
                        </span>
                      ))}
                    </p>
                    <div className="relative h-2.5 overflow-hidden rounded-full bg-foreground/[0.06]" aria-hidden>
                      <div
                        className={cn("absolute inset-y-0 left-0 rounded-full", unknown ? "bg-foreground/15" : "bg-foreground/25")}
                        style={{ width: `${(d.shops / most) * 100}%` }}
                      />
                      <div
                        className={cn("absolute inset-y-0 left-0 rounded-full", unknown ? "bg-foreground/30" : "bg-[#1E1E1E] dark:bg-white")}
                        style={{ width: `${(d.paid / most) * 100}%` }}
                      />
                    </div>
                  </div>
                  <span className="text-right text-[14px] font-semibold tabular-nums">{formatCount(d.shops)}</span>
                  <span className="text-right text-[14px] tabular-nums">
                    {Math.round(paidShare * 100)}%
                  </span>
                  <span className="text-right text-[14px] tabular-nums text-foreground/70" title={t(`${formatCount(d.orders)} orders in all`, `${formatCount(d.orders)} طلب بالمجموع`)}>
                    {d.shops ? formatCount(d.orders / d.shops) : "0"}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 flex items-center gap-4 px-1 text-[13px] text-foreground/70">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-full bg-[#1E1E1E] dark:bg-white" aria-hidden />
              {t("paid at least once", "دفعوا ولو مرة")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-full bg-foreground/25" aria-hidden />
              {t("signed up", "سجلوا")}
            </span>
            <span>{t("Orders = average per shop", "الطلبات = المعدل لكل متجر")}</span>
          </p>
          {insight && (
            <p className="mt-4 flex items-start gap-2 rounded-2xl bg-[#EFFF00]/35 px-4 py-3 text-[14px] font-medium text-[#1E1E1E] dark:bg-[#EFFF00]/10 dark:text-[#EFFF00]">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span className="name-dir">{insight}</span>
            </p>
          )}
        </>
      )}
    </Panel>
  );
}
