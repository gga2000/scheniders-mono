// A photographed wooden hoop with whatever is stretched in it. The box is
// the hoop's own outline: its screw and shadow reach a little outside.

import type { ReactNode } from "react";
import { cn } from "../../../helpers/utils";
import { PHOTOS } from "./threads";

export function Hoop({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("relative aspect-square", className)}>
      <div className="absolute inset-[3%] isolate overflow-hidden rounded-full bg-bk-surface-alt">{children}</div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-[-8%] z-[1] bg-[length:100%_100%] bg-no-repeat"
        style={{ backgroundImage: `url(${PHOTOS}/hoop.webp)` }}
      />
    </div>
  );
}
