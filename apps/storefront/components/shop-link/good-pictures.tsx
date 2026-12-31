import { cn } from "@scheniders/shared";
import { grouped } from "@/lib/shop-link/words";
import { GoodPicture } from "./good-picture";
import { DISPLAY } from "./look";

const MOST = 9;

/** The goods of a list, one photo each with how many pieces of it. */
export function GoodPictures({ goods, label }: { goods: readonly { name: string; image: string | null; qty: number }[]; label: string }) {
  const shown = goods.length > MOST + 1 ? goods.slice(0, MOST) : goods;
  return (
    <ul aria-label={label} className="grid grid-cols-5 gap-2">
      {shown.map((good, i) => (
        <li key={i} aria-label={`${good.name}: ${grouped(good.qty)}`} className="relative">
          <GoodPicture image={good.image} sizes="100px" className="aspect-square w-full rounded-[13px]" />
          <span aria-hidden="true" className={cn("absolute -bottom-1 -right-1 rounded-full bg-[#1d1715] px-2 pb-0.5 pt-1 text-[14px] font-bold leading-none text-[#ffd29a]", DISPLAY)}>{grouped(good.qty)}</span>
        </li>
      ))}
      {goods.length > shown.length && <li className={cn("grid aspect-square place-items-center rounded-[13px] bg-[#f1ebdf] text-[18px] font-bold", DISPLAY)}>+{grouped(goods.length - shown.length)}</li>}
    </ul>
  );
}
