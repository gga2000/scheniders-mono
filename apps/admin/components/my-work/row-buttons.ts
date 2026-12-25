import { DARK_FILL, QUIET_FILL } from "@/components/shared/kit";
import { cn } from "@/lib/utils";

/** A button at the end of a row; on a phone tall enough for a thumb. */
const ROW_BUTTON =
  "inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/40 max-sm:h-11 max-sm:rounded-xl max-sm:px-3 max-sm:text-sm";

/** The work itself: call, reply, check. */
export const ROW_MAIN = cn(ROW_BUTTON, DARK_FILL);
/** Everything beside it, and the way to the shop. */
export const ROW_QUIET = cn(ROW_BUTTON, QUIET_FILL);
