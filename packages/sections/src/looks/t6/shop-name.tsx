// The shop's name in the bar. Most shops are called more than one short
// word, so a long name is set smaller, and what still does not fit is cut at
// its end, never at its first letters.

import { cn } from "../../helpers/utils";
import { Wordmark, type LookHeaderState } from "../t3/chrome.client";

/** Half a phone's width, in vw: what the menu and the cart leave free. */
const ROOM = 50;

export function ShopName({ h, className }: { h: LookHeaderState; className?: string }) {
  const letters = Math.max(h.wordmark.length, 1);
  const arabic = /\p{Script=Arabic}/u.test(h.wordmark);
  return (
    <div className={cn("min-w-0 max-w-[52vw] [direction:ltr] lg:max-w-[30vw]", className)}>
      <div style={{ fontSize: `min(1em, max(1.05rem, ${(ROOM / (letters * 0.56)).toFixed(2)}vw))` }}>
        <Wordmark h={h} className={arabic ? "[&>span]:[direction:rtl]" : undefined} />
      </div>
    </div>
  );
}
