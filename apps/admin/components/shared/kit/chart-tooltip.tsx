import type { ReactNode } from "react";

/**
 * What a chart shows under the pointer: the bar's name, then its number in
 * words ("12 orders", "43,800 IQD"). Drawn as a card, so it reads in dark too.
 * Give it to recharts as `<Tooltip content={<ChartTooltip format={...} />} />`.
 */
export function ChartTooltip<Row>({
  active,
  payload,
  label,
  name,
  format,
}: {
  /** The next three come from recharts. */
  active?: boolean;
  payload?: ReadonlyArray<{ payload: Row; value?: number; name?: string }>;
  label?: string | number;
  /** The bar's name, when the axis word is not it ("Week of 23 Nov"). */
  name?: (row: Row, label: string | number | undefined) => ReactNode;
  /** The number in words. One line, or one for each part of a stack. */
  format: (row: Row, parts: ReadonlyArray<{ name?: string; value?: number }>) => ReactNode;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-[13px] shadow-lg">
      <p className="font-semibold text-foreground">{name ? name(row, label) : label}</p>
      <div className="tabular-nums text-foreground/70">{format(row, payload)}</div>
    </div>
  );
}
