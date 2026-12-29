// A road sign: a plate in the shop's colour, with the light line that runs
// inside the edge of every sign on the road.

import type { ReactNode } from "react";
import { cn } from "../../../helpers/utils";

/** `inside` = the classes of the room within the line. */
export function RoadSign({ className, inside, children }: { className?: string; inside: string; children: ReactNode }) {
  return (
    <div className={cn("relative rounded-[30px] bg-bk-primary p-2 text-bk-on-primary lg:rounded-[44px] lg:p-3", className)}>
      <div className={cn("rounded-[23px] border-[3px] border-current lg:rounded-[34px] lg:border-4", inside)}>{children}</div>
    </div>
  );
}
