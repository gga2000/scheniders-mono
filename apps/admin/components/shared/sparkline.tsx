import { sparklinePath } from "@/lib/sparkline-path";

interface SparklineProps {
  data: number[];
  color?: string;
  height?: number;
  className?: string;
}

/** A plain small line, no filled area (board v6: no gradients). */
export function Sparkline({
  data,
  color = "var(--pastel-green)",
  height = 24,
  className = "",
}: SparklineProps) {
  if (data.length === 0) return null;
  const line = sparklinePath(data);

  return (
    <div className={className} style={{ width: "100%", height, padding: 1 }}>
      {line && (
        <svg
          viewBox={`0 0 ${line.width} 1`}
          preserveAspectRatio="none"
          aria-hidden="true"
          style={{ display: "block", width: "100%", height: "100%", overflow: "visible" }}
        >
          <path d={line.d} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        </svg>
      )}
    </div>
  );
}
