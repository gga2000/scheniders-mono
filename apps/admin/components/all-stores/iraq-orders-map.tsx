"use client";

import { useMemo, useState } from "react";
import { IRAQ_GOVERNORATE_PATHS, IRAQ_MAP_HEIGHT, IRAQ_MAP_WIDTH } from "@scheniders/shared/iraq-map-paths";
import { useConsoleLang } from "@/lib/console-lang";
import { governorateName } from "@/lib/all-stores";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Where orders go, on a map of Iraq: each governorate in ink as deep as its
 * share of the busiest one. Neutral ink, not a colour: nothing here needs
 * action. A click picks the governorate as the page's filter; the picked one
 * is outlined. The numbers are in each shape's title and in the list beside.
 */
export function IraqOrdersMap({
  counts,
  picked,
  onPick,
}: {
  counts: ReadonlyArray<{ code: string; orders: number }>;
  picked: string | null;
  onPick: (code: string | null) => void;
}) {
  const lang = useConsoleLang();
  const [hover, setHover] = useState<string | null>(null);
  const byCode = useMemo(() => new Map(counts.map((c) => [c.code, c.orders])), [counts]);
  const max = Math.max(1, ...counts.map((c) => c.orders));
  const total = counts.reduce((sum, c) => sum + c.orders, 0);
  const shown = hover ?? picked;
  const shownCount = shown ? (byCode.get(shown) ?? 0) : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${IRAQ_MAP_WIDTH} ${IRAQ_MAP_HEIGHT}`}
        className="mx-auto block h-auto w-full max-w-[280px]"
        role="group"
        aria-label={lang === "ar" ? "خريطة الطلبات حسب المحافظة" : "Orders by governorate, map"}
      >
        {IRAQ_GOVERNORATE_PATHS.map((gov) => {
          const n = byCode.get(gov.code) ?? 0;
          // A square root keeps Baghdad from washing every other governorate out.
          const depth = n > 0 ? 0.12 + 0.78 * Math.sqrt(n / max) : 0;
          const name = governorateName(gov.code, lang);
          const isPicked = picked === gov.code;
          return (
            <path
              key={gov.code}
              d={gov.d}
              role="button"
              tabIndex={0}
              aria-pressed={isPicked}
              aria-label={`${name}: ${formatCount(n)}`}
              className={cn(
                "cursor-pointer outline-none transition-[fill-opacity] duration-150 focus-visible:stroke-foreground",
                n > 0 ? "fill-foreground" : "fill-foreground/[0.04]",
                isPicked ? "stroke-emerald-500" : "stroke-[var(--card-bg)]",
              )}
              style={n > 0 ? { fillOpacity: hover === gov.code ? Math.min(1, depth + 0.12) : depth } : undefined}
              strokeWidth={isPicked ? 3 : 1.2}
              onMouseEnter={() => setHover(gov.code)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(gov.code)}
              onBlur={() => setHover(null)}
              onClick={() => onPick(isPicked ? null : gov.code)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onPick(isPicked ? null : gov.code);
                }
              }}
            >
              <title>{`${name}: ${formatCount(n)}`}</title>
            </path>
          );
        })}
      </svg>
      <p className="mt-2 h-5 text-center text-[13px] text-foreground/70" aria-live="polite">
        {shown ? (
          <>
            <span className="font-semibold text-foreground">{governorateName(shown, lang)}</span>{" "}
            <span className="tabular-nums">
              {formatCount(shownCount ?? 0)}
              {total > 0 && ` · ${Math.round(((shownCount ?? 0) / total) * 100)}%`}
            </span>
          </>
        ) : lang === "ar" ? (
          "اضغط على محافظة حتى تشوف طلباتها بس"
        ) : (
          "Click a governorate to see only its orders"
        )}
      </p>
    </div>
  );
}
