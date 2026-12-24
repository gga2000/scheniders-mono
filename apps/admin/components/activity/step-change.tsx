import type { StepValue } from "@/lib/activity-change";
import { TONE, type Tone } from "@/components/shared/kit";
import { cn } from "@/lib/utils";

/** A change to many cells (Plans and prices) shows its first two; the rest are on its hover. */
const SHOWN = 2;

const inWords = ({ label, before, after }: StepValue) => `${label ? `${label}: ` : ""}${before === undefined ? after : `${before} to ${after}`}`;

/** What a step changed: the old value, then the new one. Only the new one when the log kept no old one. */
export function StepChangeValues({ values, stops }: { values: readonly StepValue[]; stops: boolean }) {
  const more = values.slice(SHOWN);
  return (
    <div className="space-y-1.5">
      {values.slice(0, SHOWN).map((value) => (
        <p key={value.label ?? value.after} className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-foreground/70">
          {value.label && <span className="mr-0.5">{value.label}</span>}
          {value.before !== undefined && (
            <>
              <Value tone="grey">{value.before}</Value>
              to
            </>
          )}
          <Value tone={stops ? "red" : "green"}>{value.after}</Value>
        </p>
      ))}
      {more.length > 0 && (
        <p className="text-[13px] text-foreground/70" title={more.map(inWords).join("\n")}>
          and {more.length} more
        </p>
      )}
    </div>
  );
}

function Value({ tone, children }: { tone: Tone; children: string }) {
  return (
    <span title={children} className={cn("name-dir inline-block max-w-[220px] truncate rounded-full px-2.5 py-0.5 text-[13px] font-semibold tabular-nums", TONE[tone].soft)}>
      {children}
    </span>
  );
}
