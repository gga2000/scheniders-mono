"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";

const COMPUTER = "(min-width: 1024px)";

/**
 * The stack is native <details>, one open at a time, so it opens without
 * this code. This keeps the tapped box under the shopper's finger when the
 * box above it closes, keeps one box open on a computer (its contents fill
 * the other half of the section), and fetches the closed boxes' photos once
 * the page is quiet so a lid never lifts on an empty box.
 */
export function StackKeeper({ className, children }: { className?: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const load = () => {
      root.current?.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((img) => {
        img.loading = "eager";
      });
    };
    const timer = window.setTimeout(load, 2500);
    return () => window.clearTimeout(timer);
  }, []);

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const box = e.target instanceof Element ? e.target.closest("summary")?.parentElement : null;
    if (!(box instanceof HTMLDetailsElement)) return;
    if (box.open) {
      if (window.matchMedia(COMPUTER).matches) e.preventDefault();
      return;
    }
    const before = box.getBoundingClientRect().top;
    box.addEventListener(
      "toggle",
      () => {
        const moved = box.getBoundingClientRect().top - before;
        if (Math.abs(moved) > 1) window.scrollBy({ top: moved, behavior: "instant" });
      },
      { once: true },
    );
  };

  return (
    <div ref={root} className={className} onClickCapture={onClick}>
      {children}
    </div>
  );
}
