"use client";

import { useMemo } from "react";
import { Undo2 } from "lucide-react";
import { cn } from "@scheniders/shared";
import { goodKey, withAsk } from "@/lib/shop-link/cart";
import type { ShopAsk } from "@/lib/shop-link/page-data";
import { grouped } from "@/lib/shop-link/words";
import { GoodPictures } from "../good-pictures";
import { CARD, DISPLAY, QUIET, SOFT_BUTTON } from "../look";
import { useShop } from "../shop-context";
import { Steps } from "./steps";

/** A list it sent that has no answer yet, or that did not go through. Either way its goods can go back among what it is picking. */
export function AskCard({ ask }: { ask: ShopAsk }) {
  const { page, words, dozens, putList, tell, go, busy } = useShop();
  const images = useMemo(() => new Map(page.goods.map((good) => [goodKey(good), good.image])), [page.goods]);
  const total = ask.lines.reduce((sum, line) => sum + line.qty * line.price, 0);
  const back = async () => {
    if (ask.waiting && !(await tell({ say: "drop", id: ask.id }))) return;
    putList(withAsk(dozens, ask));
    go("goods");
  };
  return (
    <li className={cn(CARD, "grid gap-4 p-4")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className={cn("text-left text-[20px] font-bold leading-tight", DISPLAY)}>{ask.waiting ? words.newList : words.notDone}</h2>
          <p className={cn("text-left text-[14px] font-semibold first-letter:uppercase [unicode-bidi:plaintext]", QUIET)}>{ask.waiting ? words.waits : words.ago(page.today, ask.day)}</p>
        </div>
        <p className={cn("shrink-0 text-[24px] font-bold leading-none", DISPLAY, !ask.waiting && QUIET)}>{grouped(total)}</p>
      </div>
      <GoodPictures label={words.newList} goods={ask.lines.map((line) => ({ name: line.name, image: images.get(goodKey(line)) ?? null, qty: line.qty }))} />
      {ask.note && <p className="rounded-[14px] bg-[#f4efe6] px-3.5 py-2.5 text-left text-[14px] font-semibold leading-snug [unicode-bidi:plaintext]">{ask.note}</p>}
      {ask.waiting && <Steps names={words.steps} at={0} />}
      <button type="button" disabled={busy} onClick={() => void back()} className={SOFT_BUTTON}><Undo2 className="size-[18px]" aria-hidden="true" />{ask.waiting ? words.takeBack : words.pickAgain}</button>
    </li>
  );
}
