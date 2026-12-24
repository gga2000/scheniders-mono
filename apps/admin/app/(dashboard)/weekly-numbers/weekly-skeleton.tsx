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
      <SkeletonRows count={1} row="h-5" className="w-64" />
      <NumberStrip columns={4} label="This week's numbers">
        {LABELS.map((label, at) => (
          <div key={label} className={at === LABELS.length - 1 ? "col-span-2 grid" : "grid"}>
            <NumberCell label={label} value="..." />
          </div>
        ))}
      </NumberStrip>
      <div className="pastel-card p-4">
        <SkeletonRows count={8} row="h-9" />
      </div>
    </>
  );
}
