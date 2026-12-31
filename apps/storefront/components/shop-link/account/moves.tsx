"use client";

import { useState } from "react";
import { cn } from "@scheniders/shared";
import { CARD, DISPLAY, QUIET } from "../look";
import { useShop } from "../shop-context";
import { MoveLine } from "./move-line";

const FIRST = 5;

/** What happened between the two, the newest first. */
export function Moves() {
  const { page, words } = useShop();
  const [all, setAll] = useState(false);
  const { moves } = page;
  if (moves.length === 0) return <p className={cn("py-12 text-center text-[17px] font-semibold", QUIET)}>{words.noMoves}</p>;
  return (
    <section className={cn(CARD, "px-4 pb-1.5 pt-4")}>
      <h2 className={cn("pb-1 text-left text-[20px] font-bold leading-tight", DISPLAY)}>{words.moves}</h2>
      <ul className="divide-y divide-[#ece7df]">
        {(all ? moves : moves.slice(0, FIRST)).map((move) => <MoveLine key={move.id} move={move} today={page.today} words={words} />)}
      </ul>
      {!all && moves.length > FIRST && <button type="button" onClick={() => setAll(true)} className="min-h-12 w-full border-t border-[#ece7df] text-[15px] font-bold">{words.allMoves(moves.length)}</button>}
    </section>
  );
}
