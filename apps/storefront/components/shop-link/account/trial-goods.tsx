"use client";

import { cn } from "@scheniders/shared";
import { grouped } from "@/lib/shop-link/words";
import { GoodPictures } from "../good-pictures";
import { CARD, DISPLAY, QUIET } from "../look";
import { useShop } from "../shop-context";

/** Goods that stand in the shop and are not owed yet: it pays for what sells. */
export function TrialGoods() {
  const { page, words } = useShop();
  if (page.trial.length === 0) return null;
  const worth = page.trial.reduce((sum, good) => sum + good.pieces * good.price, 0);
  return (
    <section className={cn(CARD, "grid gap-3.5 p-4")}>
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className={cn("text-left text-[20px] font-bold leading-tight", DISPLAY)}>{words.trial}</h2>
          <p className={cn("text-[22px] font-bold leading-none", DISPLAY)}>{grouped(worth)}</p>
        </div>
        <p className={cn("pt-0.5 text-left text-[14px] font-semibold [unicode-bidi:plaintext]", QUIET)}>{words.trialRule}</p>
      </div>
      <GoodPictures label={words.trial} goods={page.trial.map((good) => ({ name: good.name, image: good.image, qty: good.pieces }))} />
    </section>
  );
}
