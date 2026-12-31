"use client";

import { useEffect, useRef } from "react";
import { day, price, reveals, roads, run, stage } from "./motion";
import { show } from "./show.motion";

/** Starts what moves in one block of the look's pages. It draws nothing: it
 *  stands at the end of the block and finds it, so the block itself stays
 *  server-drawn. `hours` are the names of the parts of the day, "|" between them. */
export function RihlaMotion({ hours = "" }: { hours?: string }) {
  const mark = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const root = mark.current?.closest<HTMLElement>("[data-rh-page]");
    if (!root) return;
    return run(root, [stage, show, reveals, price, roads, day(hours.split("|"))]);
  }, [hours]);
  return <span ref={mark} hidden />;
}
