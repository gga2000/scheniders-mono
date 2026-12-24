/**
 * The line of a small chart, in a box of `width` steps (one per value) by 1,
 * y growing downwards. The curve and the scale are the ones recharts drew
 * (monotone curve, zero at the bottom, a rounded top), without its 165 kB.
 */
export interface SparklinePath {
  d: string;
  width: number;
}

/** The top of the scale: four rounded steps that just cover `max`. */
export function sparklineTop(max: number): number {
  const rough = max / 4;
  const digits = Math.floor(Math.log10(rough)) + 1;
  const unit = 10 ** digits;
  const part = digits === 1 ? 0.1 : 0.05;
  // 1e-9: 0.3 / 0.05 is 5.999…, not a step more.
  return Math.ceil(rough / unit / part - 1e-9) * part * unit * 4;
}

const round = (n: number): number => Math.round(n * 1e4) / 1e4;

export function sparklinePath(data: readonly number[]): SparklinePath | null {
  // One value has no line to draw.
  if (data.length < 2) return null;
  const low = Math.min(0, ...data);
  const high = Math.max(0, ...data);
  const top = high > 0 ? sparklineTop(high) : high;
  const y = data.map((value) => (top === low ? 1 : (top - value) / (top - low)));

  const last = y.length - 1;
  const slope = y.slice(1).map((value, i) => value - y[i]);
  // Fritsch-Carlson tangents: the curve never rises above or dips below its points.
  const tangent = y.map((_, i) => {
    if (i === 0 || i === last) return 0;
    const [before, after] = [slope[i - 1], slope[i]];
    return (Math.sign(before) + Math.sign(after)) * Math.min(Math.abs(before), Math.abs(after), Math.abs(before + after) / 4);
  });
  tangent[0] = last === 1 ? slope[0] : (3 * slope[0] - tangent[1]) / 2;
  tangent[last] = last === 1 ? slope[0] : (3 * slope[last - 1] - tangent[last - 1]) / 2;

  const third = 1 / 3;
  const curves = slope.map(
    (_, i) =>
      `C${round(i + third)},${round(y[i] + tangent[i] * third)},${round(i + 1 - third)},${round(y[i + 1] - tangent[i + 1] * third)},${i + 1},${round(y[i + 1])}`,
  );
  return { d: `M0,${round(y[0])}${curves.join("")}`, width: last };
}
