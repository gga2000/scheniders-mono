"use client";

import type { ComponentType, ReactNode } from "react";
import { LazyPart } from "@/components/shared/lazy-part";

interface HomeChartProps<P extends object> {
  /** Kept outside the component, so the same download is asked for once. */
  load: () => Promise<ComponentType<P>>;
  props: P;
  /** What holds the chart's place until it is here. */
  coming?: ReactNode;
}

/**
 * A chart on Home. The chart library alone is a fifth of the page, and all
 * four charts sit below the first screen, so it downloads right after the page
 * instead of with it. The card, its title and its numbers do not wait for it.
 */
export function HomeChart<P extends object>({ load, props, coming }: HomeChartProps<P>) {
  return (
    <LazyPart
      name="Home charts"
      load={load}
      when
      props={props}
      fallback={coming ?? <div className="h-full min-h-[inherit] w-full animate-pulse rounded-xl bg-gray-200/30" />}
    />
  );
}
