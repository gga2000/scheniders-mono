/** The outline of a round paper doily with `bumps` scallops, in a 200 box. */
export function scallopPath(bumps: number, radius = 92): string {
  const point = (i: number) => {
    const a = (i / bumps) * Math.PI * 2 - Math.PI / 2;
    return [100 + radius * Math.cos(a), 100 + radius * Math.sin(a)].map((n) => n.toFixed(2)).join(" ");
  };
  const r = (radius * Math.sin(Math.PI / bumps)).toFixed(2);
  return `M${point(0)}${Array.from({ length: bumps }, (_, i) => `A${r} ${r} 0 0 1 ${point(i + 1)}`).join("")}Z`;
}

/** The doily itself, filled with the text colour of whatever it lies on. */
export function Scallop({ bumps = 20, className }: { bumps?: number; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 200" fill="currentColor" aria-hidden="true">
      <path d={scallopPath(bumps)} />
    </svg>
  );
}
