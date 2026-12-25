import { RollingNumber } from "@scheniders/ui/rolling-number";

/**
 * A number whose digits roll up from 0 the first time it is drawn, and roll to
 * the new value when it changes. With less motion asked for, it is the number
 * from the start.
 */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  return <RollingNumber from={0} value={value} format={format} className="tabular-nums" />;
}
