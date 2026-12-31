import { Banknote, ClipboardList, HandCoins, NotebookText, Tag, Undo2 } from "lucide-react";
import { cn } from "@scheniders/shared";
import type { ShopMove } from "@/lib/shop-link/page-data";
import { grouped, type ShopWords } from "@/lib/shop-link/words";
import { DISPLAY, GREEN, QUIET } from "../look";

const ICON = { list: ClipboardList, pay: Banknote, back: Undo2, open: NotebookText, trial: HandCoins, sold: Tag, tback: Undo2 } as const;

/** One line of the account: what it was, when, and what it did to the number. */
export function MoveLine({ move, today, words }: { move: ShopMove; today: string; words: ShopWords }) {
  const Icon = ICON[move.kind];
  const goods = move.lines.map((line) => `${line.name} (${grouped(line.qty)})`).join("، ");
  const when = [words.ago(today, move.day), move.kind === "pay" && move.method ? words.method[move.method] : ""].filter(Boolean).join("، ");
  return (
    <li className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 py-3">
      <span className={cn("grid size-11 place-items-center rounded-[14px]", move.kind === "pay" ? "bg-[#1f7a4a]/[0.14] text-[#1a7440]" : "bg-[#f1ebdf]")}><Icon className="size-5" aria-hidden="true" /></span>
      <div className="min-w-0">
        <p className="truncate text-left text-[16px] font-bold leading-snug [unicode-bidi:plaintext]">{words.move(move)}</p>
        <p className={cn("text-left text-[13.5px] font-semibold leading-snug first-letter:uppercase [unicode-bidi:plaintext]", QUIET)}>{when}</p>
        {goods && <p className={cn("line-clamp-2 text-left text-[13.5px] font-medium leading-snug [unicode-bidi:plaintext]", QUIET)}>{goods}</p>}
      </div>
      {move.adds === 0 ? (
        <span className={cn("text-[13.5px] font-bold", QUIET)}>{words.notOwed}</span>
      ) : (
        <bdi dir="ltr" className={cn("whitespace-nowrap text-[19px] font-bold", DISPLAY, move.adds < 0 && GREEN)}>{move.adds < 0 ? "−" : "+"} {grouped(Math.abs(move.adds))}</bdi>
      )}
    </li>
  );
}
