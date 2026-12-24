import { PageHead, SkeletonRows } from "@/components/shared/kit";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";

export default function HealthLoading() {
  return (
    <div className="p-4 md:p-6 space-y-6">
      <PageHead title="Shops at risk" />
      <div className="h-12 rounded-xl bg-foreground/5 animate-pulse" />
      <NumberStrip columns={4} label="Shop health numbers">
        {/* The two cells with a note keep its line, as the page draws them while it reads. */}
        {[
          { label: "Active shops, now", note: "..." },
          { label: "Orders, last 24 hours" },
          { label: "Shops at risk, now" },
          { label: "New shops, this month", note: "..." },
        ].map(({ label, note }) => (
          <NumberCell key={label} label={label} value="..." note={note} />
        ))}
      </NumberStrip>
      <div className="pastel-card p-4">
        <SkeletonRows count={4} />
      </div>
    </div>
  );
}
