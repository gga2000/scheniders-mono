import { memo } from "react";
import { Plus } from "lucide-react";
import { cn } from "@scheniders/shared";
import { DOZEN } from "@scheniders/shared/wholesale";
import { mostOf, priceAt } from "@/lib/shop-link/cart";
import type { ShopGood } from "@/lib/shop-link/page-data";
import { grouped, type ShopWords } from "@/lib/shop-link/words";
import { GoodPicture } from "../good-picture";
import { CARD, DISPLAY, GREEN, QUIET, RED } from "../look";
import { DozensStepper } from "./dozens-stepper";
import { SavePhoto } from "./save-photo";

interface Props {
  good: ShopGood;
  id: string;
  dozens: number;
  bulkDozens: number;
  words: ShopWords;
  pick: (key: string, dozens: number) => void;
}

/** One good: its photo, the shop's own price for a piece and for a dozen, and how many dozens it wants. */
export const GoodCard = memo(function GoodCard({ good, id, dozens, bulkDozens, words, pick }: Props) {
  const most = mostOf(good);
  const wanted = Math.min(dozens, most);
  const price = priceAt(good, wanted, bulkDozens);
  const cheaper = good.bulk_price < good.price && most >= bulkDozens;
  return (
    <li className={cn(CARD, "flex flex-col gap-1.5 p-2 pb-2.5")}>
      <div className="relative">
        <GoodPicture image={good.image} sizes="(max-width: 560px) 48vw, 268px" className={cn("aspect-square w-full rounded-[15px]", most === 0 && "opacity-60")} />
        {good.image && <SavePhoto image={good.image} name={good.name} label={words.savePhoto(good.name)} />}
      </div>
      <h2 className="line-clamp-2 min-h-[1.3em] px-1 text-left text-[15px] font-bold leading-[1.3] [unicode-bidi:plaintext]">{good.name}</h2>
      <div className="mt-auto grid gap-1.5">
        <p className="flex flex-wrap items-baseline justify-between gap-x-2 px-1">
          <span className={cn("text-[25px] font-bold leading-none", DISPLAY, RED)}>{grouped(price)}</span>
          <span className={cn("whitespace-nowrap text-[13px] font-semibold", QUIET)}>{words.dozenPrice(price * DOZEN)}</span>
        </p>
        {cheaper && <p className={cn("px-1 text-left text-[13px] font-bold [unicode-bidi:plaintext]", wanted >= bulkDozens ? QUIET : GREEN)}>{words.bulk(bulkDozens, good.bulk_price)}</p>}
        {most === 0 ? (
          <p className={cn("grid min-h-12 place-items-center rounded-[15px] bg-[#f4efe6] px-2 text-center text-[14px] font-bold", QUIET)}>{good.in_stock ? words.fewLeft : words.gone}</p>
        ) : wanted > 0 ? (
          <DozensStepper name={good.name} dozens={wanted} most={most} words={words} onDozens={(n) => pick(id, n)} />
        ) : (
          <button type="button" aria-label={words.add(good.name)} onClick={() => pick(id, 1)} className="flex min-h-12 items-center justify-center gap-1.5 rounded-[15px] bg-[#f1ebdf] text-[15px] font-bold active:bg-[#e7decf]">
            <Plus className="size-[18px]" strokeWidth={2.75} aria-hidden="true" />
            {words.dozenWord(1)}
          </button>
        )}
      </div>
    </li>
  );
});
