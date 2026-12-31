import type { ReactNode } from "react";
import { cn } from "@scheniders/shared";

/** The slats of a shop's roll shutter: red, with a dark line under each. */
export const SHUTTER_SLATS = { backgroundColor: "#d91f36", backgroundImage: "repeating-linear-gradient(to bottom, transparent 0 25px, #a81226 25px 28px)" } as const;

/**
 * A roll shutter over a place: it hangs at the top and comes down over all of
 * it. The words are painted on it, so they come down with it. Its parent is
 * `relative` and cuts what stands past its edge.
 */
export function Shutter({ down, className, children }: { down: boolean; className?: string; children: ReactNode }) {
  return (
    <div
      aria-hidden={!down}
      className={cn("absolute inset-0 grid place-content-center px-5 text-center text-white transition-transform duration-1000 ease-[cubic-bezier(.5,0,.2,1)] motion-reduce:duration-0", down ? "translate-y-0" : "-translate-y-[calc(100%-26px)]", className)}
      style={SHUTTER_SLATS}
    >
      {children}
      <i className="absolute bottom-0 left-1/2 h-3.5 w-[90px] -translate-x-1/2 rounded-t-md bg-[#1d1715]" />
    </div>
  );
}
