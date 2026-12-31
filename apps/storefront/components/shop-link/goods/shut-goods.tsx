import { MessageCircle } from "lucide-react";
import { cn } from "@scheniders/shared";
import { Shutter } from "@scheniders/ui/shutter";
import { DISPLAY, QUIET, WHITE_BUTTON } from "../look";
import { useShop } from "../shop-context";

/** The shutter over the goods while the merchant changes his prices: when he is back, and no price at all. */
export function ShutGoods({ until }: { until: string | null }) {
  const { page, words, chat } = useShop();
  const hello = chat(words.sayHello(page.shop.name));
  return (
    <div className="grid justify-items-center gap-4 pt-3">
      <section className="relative h-[min(58dvh,460px)] w-full overflow-hidden rounded-[22px]">
        <Shutter down>
          <h2 className={cn("text-[40px] font-bold leading-tight", DISPLAY)}>{words.shut}</h2>
          <p role="status" className={cn("mt-2 text-[26px] font-bold text-[#ffd29a] [unicode-bidi:plaintext]", DISPLAY)}>{words.back(until, page.today)}</p>
        </Shutter>
      </section>
      <p className={cn("px-4 text-center text-[15px] font-semibold", QUIET)}>{words.shutRest}</p>
      {hello && <a href={hello} target="_blank" rel="noreferrer" className={WHITE_BUTTON}><MessageCircle className="size-[18px]" aria-hidden="true" />{words.message}</a>}
    </div>
  );
}
