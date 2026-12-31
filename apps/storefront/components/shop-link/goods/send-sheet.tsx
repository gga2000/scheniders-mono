"use client";

import { useId, useState } from "react";
import { Send } from "lucide-react";
import { cn } from "@scheniders/shared";
import { itemsOf, mostOf, type CartView } from "@/lib/shop-link/cart";
import { grouped } from "@/lib/shop-link/words";
import { GoodPicture } from "../good-picture";
import { DISPLAY, GREEN_BUTTON, NOTE, QUIET } from "../look";
import { Sheet } from "../sheet";
import { useShop } from "../shop-context";
import { DozensStepper } from "./dozens-stepper";

/** The whole list before it goes: change a number, add a word, send. */
export function SendSheet({ open, id, view, trouble, onClose }: { open: boolean; id: string; view: CartView; trouble: string | null; onClose: () => void }) {
  const { page, words, pick, putList, tell, go, busy } = useShop();
  const [note, setNote] = useState("");
  const noteId = useId();
  const send = async () => {
    if (!(await tell({ say: "ask", id, items: itemsOf(view), note: note.trim() }))) return;
    putList({});
    setNote("");
    onClose();
    go("lists");
  };
  return (
    <Sheet open={open} title={words.yourList} close={words.close} onClose={onClose}>
      <div className="grid gap-4 px-5">
        {trouble ? <p role="alert" className={NOTE}>{trouble}</p> : view.short && <p className={NOTE}>{words.short}</p>}
        <ul className="divide-y divide-[#ece7df]">
          {view.lines.map(({ key, good, dozens, price, amount }) => (
            <li key={key} className="grid grid-cols-[60px_minmax(0,1fr)_148px] items-center gap-3 py-3">
              <GoodPicture image={good.image} sizes="60px" className="size-[60px] rounded-[14px]" />
              <div className="min-w-0">
                <p className="line-clamp-2 text-left text-[15px] font-bold leading-[1.3] [unicode-bidi:plaintext]">{good.name}</p>
                <p className={cn("text-left text-[13px] font-semibold [unicode-bidi:plaintext]", QUIET)}>{words.pieceAt(price)}</p>
                <p className={cn("text-[19px] font-bold leading-tight", DISPLAY)}>{grouped(amount)}</p>
              </div>
              <DozensStepper name={good.name} dozens={dozens} most={mostOf(good)} words={words} onDozens={(n) => { pick(key, n); if (n <= 0 && view.lines.length === 1) onClose(); }} />
            </li>
          ))}
        </ul>
        <div>
          <label htmlFor={noteId} className="block pb-1.5 text-left text-[15px] font-bold">{words.note}</label>
          <textarea id={noteId} rows={2} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} className="block w-full resize-none rounded-[16px] bg-[#f4efe6] px-4 py-3 text-left text-[16px] font-semibold outline-none [unicode-bidi:plaintext] focus:shadow-[inset_0_0_0_2px_#1d1715]" />
        </div>
      </div>
      <div className="sticky bottom-0 mt-4 flex items-center justify-between gap-3 border-t border-[#ece7df] bg-white pb-[max(14px,env(safe-area-inset-bottom))] pl-5 pr-4 pt-3">
        <div className="min-w-0">
          <p className={cn("text-[30px] font-bold leading-none", DISPLAY)}>{grouped(view.total)}</p>
          <p className={cn("truncate pt-1 text-left text-[13px] font-semibold [unicode-bidi:plaintext]", QUIET)}>{words.after(page.balance + view.total)}</p>
        </div>
        <button type="button" disabled={busy} onClick={() => void send()} className={cn(GREEN_BUTTON, "min-h-14 shrink-0 px-6 text-[16px]")}>
          <Send className="size-[18px]" aria-hidden="true" />
          {busy ? words.sending : words.sendNow}
        </button>
      </div>
    </Sheet>
  );
}
