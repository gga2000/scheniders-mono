"use client";

import { cn } from "@scheniders/shared";
import { QUIET, SOFT_BUTTON } from "../look";
import { useShop } from "../shop-context";
import { AskCard } from "./ask-card";
import { ListCard } from "./list-card";

/** The lists it sent and where each one is, the newest first. */
export function ListsTab() {
  const { page, words, go } = useShop();
  if (page.asks.length === 0 && page.lists.length === 0) {
    return (
      <div className="grid justify-items-center gap-5 px-4 py-20 text-center">
        <p className={cn("text-[17px] font-semibold", QUIET)}>{words.noLists}</p>
        <button type="button" onClick={() => go("goods")} className={cn(SOFT_BUTTON, "bg-[#1d1715] text-white")}>{words.toGoods}</button>
      </div>
    );
  }
  return (
    <ul className="grid gap-3 pt-3">
      {page.asks.map((ask) => <AskCard key={ask.id} ask={ask} />)}
      {page.lists.map((list) => <ListCard key={list.id} list={list} />)}
    </ul>
  );
}
