import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { SkeletonRows } from "@/components/shared/kit";

const LABELS = [
  "Trials started",
  "First order in 72 hours",
  "Became paying",
  "Paying shops",
  "New shops",
  "Stopped paying",
  "Trial WhatsApp cost",
];

/** The page's shape while its weeks are read: this week's strip, then one line a week. */
export function WeeklySkeleton() {
  return (
    <>
      <NumberStrip columns={4} label="This week's numbers">
        {LABELS.map((label) => (
          <NumberCell key={label} label={label} value="..." />
        ))}
        <div className="bg-[var(--card-bg)]" aria-hidden="true" />
      </NumberStrip>
      <div className="pastel-card p-4">
        <SkeletonRows count={8} row="h-9" />
      </div>
    </>
  );
}
