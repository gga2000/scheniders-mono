"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { cn, PRESSABLE } from "../../../helpers/utils";
import { say } from "../../t3/shared";
import { swinging } from "./swing";

/** The strap that runs under the finger, with a mouse too. */
export function CharmRailClient({ locale, className, children }: { locale: LocaleCode; className?: string; children: ReactNode }) {
  const rail = useRef<HTMLUListElement>(null);
  const [longer, setLonger] = useState(false);
  const rtl = readsRtl(locale);

  useEffect(() => {
    const strap = rail.current;
    if (!strap) return;
    const swing = swinging(strap);
    const size = new ResizeObserver(() => setLonger(strap.scrollWidth > strap.clientWidth + 8));
    size.observe(strap);
    const off = new AbortController();
    const { signal } = off;
    const charm = (e: Event) => (e.target as Element | null)?.closest("[data-charm]") ?? null;

    // They arrive swinging.
    const seen = new IntersectionObserver(
      (all) => {
        if (!all.some((one) => one.isIntersecting)) return;
        seen.disconnect();
        strap.querySelectorAll("[data-charm]").forEach((el, i) => swing.nudge(el, (i % 2 ? -1 : 1) * (0.32 + (i % 3) * 0.1)));
      },
      { threshold: 0.35 },
    );
    seen.observe(strap);

    let from: { x: number; left: number; far: boolean } | null = null;
    let over: Element | null = null;
    strap.addEventListener("click", (e) => {
      if (from?.far) {
        e.preventDefault();
        e.stopPropagation();
      } else swing.nudge(charm(e), 0.8);
      from = null;
    }, { signal, capture: true });
    strap.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button === 0) from = { x: e.clientX, left: strap.scrollLeft, far: false };
    }, { signal });
    window.addEventListener("pointermove", (e) => {
      if (from && e.buttons === 1) {
        from.far ||= Math.abs(e.clientX - from.x) > 5;
        if (from.far) {
          strap.style.scrollSnapType = "none";
          strap.scrollLeft = from.left - (e.clientX - from.x);
        }
      }
    }, { signal });
    window.addEventListener("pointerup", () => {
      strap.style.scrollSnapType = "";
      // The click that ends a drag comes right after this one.
      if (from) window.setTimeout(() => (from = null), 0);
    }, { signal });
    strap.addEventListener("pointerover", (e) => {
      const now = e.pointerType === "mouse" ? charm(e) : null;
      if (now && now !== over && !from) swing.nudge(now, e.movementX < 0 ? 0.45 : -0.45);
      over = now;
    }, { signal });
    return () => {
      seen.disconnect();
      size.disconnect();
      swing.free();
      off.abort();
    };
  }, []);

  const run = (way: 1 | -1) => rail.current?.scrollBy({ left: way * rail.current.clientWidth * 0.7, behavior: "smooth" });
  return (
    <div className="relative">
      <ul ref={rail} className={cn(className, rtl && "[direction:rtl]")}>{children}</ul>
      <div className={cn("mt-2 hidden justify-center gap-4", longer && "lg:flex")}>
        {([-1, 1] as const).map((way) => (
          <button key={way} type="button" onClick={() => run(way)} aria-label={(way === 1) === rtl ? say(locale, "اللي قبل", "Before") : say(locale, "اللي بعد", "More")} className={cn("flex size-14 items-center justify-center rounded-[1.1rem] bg-bk-primary text-bk-on-primary", PRESSABLE)}>
            <MaterialIcon name={way === 1 ? "arrow_forward" : "arrow_back"} className="text-3xl" />
          </button>
        ))}
      </div>
    </div>
  );
}
