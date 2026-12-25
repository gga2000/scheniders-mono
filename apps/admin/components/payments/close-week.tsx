"use client";

import { Check, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatDateKey, formatWeekday } from "@/lib/format";
import { closeState, type CloseState, type MoneyClose } from "@/lib/money-close";

const MARK = "flex h-5 w-5 items-center justify-center rounded-full @xl:hidden";
const WORD = "hidden rounded-full px-2 text-[13px] font-semibold leading-5 @xl:block";

/** The last seven days, each with how it stands: closed and matching, closed with a difference, not closed, or nothing came. In a narrow card a mark says it. */
export function CloseWeek({ data, onPickDay }: { data: MoneyClose; onPickDay: (day: string) => void }) {
  const t = useT();
  const lang = useConsoleLang();
  const words: Record<CloseState, string> = {
    matches: t("closed, it matches", "انسد ومطابق"),
    differs: t("closed with a difference", "انسد وبيه فرق"),
    open: t("not closed", "ما انسد"),
    quiet: t("no receipts", "ماكو وصولات"),
  };
  const short: Record<CloseState, string> = {
    matches: t("Matches", "مطابق"),
    differs: t("Differs", "بيه فرق"),
    open: t("Not closed", "ما انسد"),
    quiet: t("Nothing", "ماكو"),
  };
  return (
    <div className="grid w-full grid-cols-7 gap-1 @xl:w-auto" data-testid="close-week">
      {data.days.slice(-7).map(({ day, ...rest }) => {
        const state = closeState({ day, ...rest });
        const picked = day === data.day;
        const label = `${formatDateKey(day, false, lang)}: ${words[state]}`;
        return (
          <button
            key={day}
            type="button"
            aria-pressed={picked}
            aria-label={label}
            title={label}
            onClick={() => onPickDay(day)}
            className={cn(
              "flex min-w-0 flex-col items-center gap-1 rounded-2xl px-1 py-2 transition-colors @xl:min-w-[4.25rem]",
              picked ? "bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E]" : "text-foreground hover:bg-foreground/5",
            )}
          >
            <span className={cn("text-[13px] leading-none", !picked && "text-foreground/70")}>
              <span className="hidden @xl:inline">{formatWeekday(day, lang)}</span>
              {/* Seven Arabic day names fit a phone without their "the". */}
              <span className="@xl:hidden">{formatWeekday(day, lang).replace(/^ال/, "")}</span>
            </span>
            <span className="text-[17px] font-semibold leading-tight tabular-nums">{Number(day.slice(-2))}</span>
            <span
              className={cn(
                WORD,
                state === "matches" && "bg-emerald-300 text-emerald-950",
                state === "differs" && "bg-amber-300 text-amber-950",
                state === "open" && "ring-1 ring-inset ring-current",
                state === "quiet" && "font-normal",
              )}
              aria-hidden
            >
              {short[state]}
            </span>
            {state === "matches" && (
              <span className={cn(MARK, "bg-emerald-300 text-emerald-950")}>
                <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
              </span>
            )}
            {state === "differs" && (
              <span className={cn(MARK, "bg-amber-300 text-amber-950")}>
                <TriangleAlert className="h-3 w-3" strokeWidth={2.5} aria-hidden />
              </span>
            )}
            {state === "open" && <span className={cn(MARK, "border-2 border-dashed border-current opacity-50")} />}
            {state === "quiet" && (
              <span className={MARK}>
                <span className="h-0.5 w-2.5 rounded-full bg-current opacity-40" />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
