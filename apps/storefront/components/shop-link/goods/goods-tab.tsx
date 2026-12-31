"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { cn } from "@scheniders/shared";
import { matchesAllTokens, searchTokens } from "@scheniders/shared/arabic-search";
import { goodKey } from "@/lib/shop-link/cart";
import { DISPLAY, QUIET } from "../look";
import { useShop } from "../shop-context";
import { GoodCard } from "./good-card";
import { ShutGoods } from "./shut-goods";
import { useShownCount } from "./use-shown-count";

/** What the shop can order, at its own prices. */
export function GoodsTab() {
  const { page, words, dozens, pick } = useShop();
  const [typed, setTyped] = useState("");
  const [onlyHad, setOnlyHad] = useState(false);
  const query = useDeferredValue(typed);
  const hadSome = useMemo(() => page.goods.some((good) => good.had), [page.goods]);
  const goods = useMemo(() => {
    const tokens = searchTokens(query);
    return page.goods.filter((good) => (!onlyHad || good.had) && (tokens.length === 0 || matchesAllTokens(good.name, tokens)));
  }, [page.goods, query, onlyHad]);
  // What just came stands first on its own; a search looks through everything.
  const apart = !onlyHad && searchTokens(query).length === 0;
  const fresh = useMemo(() => (apart ? goods.filter((good) => good.fresh) : []), [goods, apart]);
  const rest = useMemo(() => (fresh.length ? goods.filter((good) => !good.fresh) : goods), [goods, fresh]);
  const { count, more } = useShownCount(rest.length, `${query}|${onlyHad}`);
  const cards = (some: typeof goods) =>
    some.map((good) => {
      const key = goodKey(good);
      return <GoodCard key={key} good={good} id={key} dozens={dozens[key] ?? 0} bulkDozens={page.bulk_dozens} words={words} pick={pick} />;
    });

  if (page.shut) return <ShutGoods until={page.shut.until} />;
  if (page.goods.length === 0) return <p className={cn("px-4 py-20 text-center text-[17px] font-semibold", QUIET)}>{words.noGoods}</p>;

  return (
    <>
      <div className="sticky top-0 z-10 -mx-3 flex gap-2 bg-[#f5f0e8] px-3 py-3">
        <label className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-[16px] bg-white pl-4 pr-3 focus-within:shadow-[inset_0_0_0_2px_#1d1715]">
          <Search className="size-5 shrink-0 text-[#66605a]" aria-hidden="true" />
          <input type="search" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={words.search} aria-label={words.search} className="min-w-0 flex-1 appearance-none bg-transparent text-left text-[16px] font-semibold outline-none [unicode-bidi:plaintext] placeholder:font-medium placeholder:text-[#7b746c]" />
        </label>
        {hadSome && (
          <button type="button" aria-pressed={onlyHad} onClick={() => { setOnlyHad(!onlyHad); window.scrollTo(0, 0); }} className="min-h-12 shrink-0 rounded-[16px] bg-white px-4 text-[15px] font-bold aria-pressed:bg-[#1d1715] aria-pressed:text-white">
            {words.had}
          </button>
        )}
      </div>
      {goods.length === 0 ? (
        <p className={cn("px-4 py-16 text-center text-[17px] font-semibold", QUIET)}>{words.noneFound}</p>
      ) : (
        <>
          {fresh.length > 0 && (
            <section className="-mx-3 mb-3 bg-[#d91f36] px-3 pb-3 pt-4 text-white">
              <h2 className={cn("mb-2.5 px-1 text-left text-[30px] font-bold leading-none", DISPLAY)}>{words.fresh}</h2>
              <ul className="grid grid-cols-2 gap-2.5 text-[#1d1715]">{cards(fresh)}</ul>
            </section>
          )}
          <ul className="grid grid-cols-2 gap-2.5">{cards(rest.slice(0, count))}</ul>
        </>
      )}
      {count < rest.length && <div ref={more} aria-hidden="true" className="h-40" />}
    </>
  );
}
