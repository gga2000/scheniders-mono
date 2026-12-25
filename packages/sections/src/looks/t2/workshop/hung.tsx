// A product hanging on Workshop's board. One of our cut-out examples hangs
// as the tool itself; a shop's own photo hangs as a print on paper.

import type { ReactNode } from "react";
import { cn } from "../../../helpers/utils";
import { isCutOut, Pic } from "../pic";

export function Hung({
  src,
  sizes,
  priority,
  className,
  children,
}: {
  src: string | null | undefined;
  sizes: string;
  priority?: boolean;
  className?: string;
  /** Laid over the print, inside its paper edge. */
  children?: ReactNode;
}) {
  if (isCutOut(src)) return <Pic src={src} alt="" mode="lift" priority={priority} sizes={sizes} className={className} />;
  return (
    <span className={cn("ws-print absolute inset-x-[4%] bottom-[2%] top-[6%] block", className)}>
      <span className="absolute inset-[4%] block overflow-hidden">
        <Pic src={src} alt="" mode="fill" priority={priority} sizes={sizes} />
        {children}
      </span>
    </span>
  );
}
