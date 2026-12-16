"use client";

import { cn } from "@/lib/utils";
import { useReducedMotion } from "./reduced-motion";
import { TONE, type Tone } from "./tone";

/** A small dot that breathes while a page is live. Still when the device asks for less motion. */
export function LiveDot({ tone = "green", className }: { tone?: Tone; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <span className={cn("relative inline-flex h-2.5 w-2.5 shrink-0", className)} aria-hidden="true">
      {!reduce && <span className={cn("absolute inset-0 animate-ping rounded-full opacity-40", TONE[tone].solid)} />}
      <span className={cn("relative inline-flex h-2.5 w-2.5 rounded-full", TONE[tone].solid)} />
    </span>
  );
}
