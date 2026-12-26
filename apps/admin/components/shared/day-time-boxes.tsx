"use client";

import { ChevronDown } from "lucide-react";
import { FIELD } from "@/components/shared/kit";
import { useT } from "@/lib/console-lang";
import { halfHours } from "@/lib/shop-window-facts";
import { cn } from "@/lib/utils";

const BOX = cn(FIELD, "h-10 px-3 text-[13px] font-semibold tabular-nums");

/**
 * A day and a time, on Baghdad's clock: "2026-12-26T10:00". The time is a list
 * and not the browser's own box, which follows the computer: on some it says
 * "10:00 AM" beside a sentence that says 10:00. Times before `min` cannot be
 * picked.
 */
export function DayTimeBoxes({ label, value, min, onChange }: { label: string; value: string; min: string; onChange: (value: string) => void }) {
  const t = useT();
  const [day = "", time = ""] = value.split("T");
  return (
    <div role="group" aria-label={label} className="flex gap-1.5">
      <input
        type="date"
        value={day}
        min={min.slice(0, 10)}
        onChange={(event) => onChange(`${event.target.value}T${time}`)}
        aria-label={t("Day", "اليوم")}
        className={cn(BOX, "min-w-0 flex-1")}
      />
      <span className="relative inline-flex shrink-0 items-center">
        <select
          value={time}
          onChange={(event) => onChange(`${day}T${event.target.value}`)}
          aria-label={t("Time, Baghdad", "الوكت، بتوقيت بغداد")}
          className={cn(BOX, "cursor-pointer appearance-none pr-9")}
        >
          {halfHours(time).map((at) => (
            <option key={at} value={at} disabled={`${day}T${at}` < min}>
              {at}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-foreground/70" aria-hidden="true" />
      </span>
    </div>
  );
}
