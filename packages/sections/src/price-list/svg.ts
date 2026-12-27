/** A drawing: its size, and what is in it as SVG markup. */
export type Drawing = readonly [width: number, height: number, art: string];

/** A drawing as a background or a mask a style can hold. */
export const svgUrl = ([width, height, art]: Drawing, stretch = false): string => {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}' viewBox='0 0 ${width} ${height}'${stretch ? " preserveAspectRatio='none'" : ""}>${art}</svg>`;
  return `url("data:image/svg+xml,${svg.replace(/[<>#%]/g, encodeURIComponent)}")`;
};

/** A drawing woven thread by thread: each row a string, each letter a thread's colour, a dot none. */
export function woven(rows: readonly string[], colours: Record<string, string>, thread = 1): string {
  return Object.entries(colours)
    .map(([letter, colour]) => {
      const runs = rows.flatMap((row, y) => [...row.matchAll(new RegExp(`${letter}+`, "g"))].map((run) => `M${run.index * thread} ${y * thread}h${run[0].length * thread}v${thread}h${-run[0].length * thread}z`));
      return runs.length ? `<path fill='${colour}' d='${runs.join("")}'/>` : "";
    })
    .join("");
}

/** A line that is level at every point it goes through, as a hill chart's is. */
export const levelLine = (points: ReadonlyArray<readonly [x: number, y: number]>): string =>
  points.slice(1).reduce((path, [x, y], i) => {
    const [fromX, fromY] = points[i];
    const half = Math.round((x - fromX) / 2);
    return `${path}C${fromX + half} ${fromY} ${x - half} ${y} ${x} ${y}`;
  }, `M${points[0].join(" ")}`);
