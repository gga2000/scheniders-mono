// A product hanging on Workshop's board. One of our cut-out examples hangs
// as the tool itself; a shop's own photo hangs as a print on paper.

import type { ReactNode } from "react";
import { cn } from "../../../helpers/utils";
import { WholePhoto } from "../../../helpers/whole-photo";
import { isCutOut, Pic } from "../pic";
import { heldTool } from "./tools";

export function Hung({
  src,
  sizes,
  priority,
  name,
  className,
  children,
}: {
  src: string | null | undefined;
  sizes: string;
  priority?: boolean;
  /** See `Pic`. */
  name?: string;
  className?: string;
  /** Laid over the photo, inside its paper edge. */
  children?: ReactNode;
}) {
  if (isCutOut(src)) return <Pic src={src} alt="" priority={priority} sizes={sizes} className={cn("ws-cut", className)} />;
  return (
    <span className={cn("ws-print block", className)}>
      <span className="ws-paper block">
        {src ? (
          <WholePhoto src={src} alt="" priority={priority} sizes={sizes} crop={0.12}>
            {children}
          </WholePhoto>
        ) : (
          <Pic src={src} alt="" name={name} sizes={sizes} />
        )}
      </span>
    </span>
  );
}

/** What holds it: an example tool rests on its own steel pins, a print hangs
 *  from one hook. Laid over the same box. */
export function Holds({ src }: { src: string | null | undefined }) {
  const tool = heldTool(src);
  if (!tool) return <span aria-hidden="true" className="ws-hook" />;
  return (
    <span aria-hidden="true" className="ws-pins pointer-events-none absolute inset-0">
      {tool.pins.map(([x, y]) => (
        <span key={x} className="ws-pin" style={{ left: `${x}%`, top: `${y}%` }} />
      ))}
    </span>
  );
}
