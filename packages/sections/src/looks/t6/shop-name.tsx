// The shop's name in the bar. Most shops are called more than one short
// word, so a long name is set smaller, and what still does not fit is cut at
// its end, never at its first letters.

import { cn } from "../../helpers/utils";
import { Wordmark, type LookHeaderState } from "../t3/chrome.client";

/** Half a phone's width: what the menu and the cart leave free. A look whose
 *  names should be fitted on a computer too gives `--room` there. */
const ROOM = "var(--room, 50vw)";

/** `cut` is the class that cuts a name that still does not fit; without one it
 *  is `truncate`. */
export function ShopName({ h, className, cut }: { h: LookHeaderState; className?: string; cut?: string }) {
  const letters = Math.max(h.wordmark.length, 1);
  const arabic = /\p{Script=Arabic}/u.test(h.wordmark);
  return (
    <div className={cn("min-w-0 max-w-[52vw] [direction:ltr] lg:max-w-[30vw]", className)}>
      <div style={{ fontSize: `min(1em, max(1.05rem, calc(${ROOM} / ${(letters * 0.56).toFixed(2)})))` }}>
        <Wordmark h={h} className={arabic ? "[&>span]:[direction:rtl]" : undefined} nameClassName={cut} />
      </div>
    </div>
  );
}
