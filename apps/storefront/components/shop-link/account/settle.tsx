"use client";

import { Check, Handshake, MessageCircle, Scale } from "lucide-react";
import { cn } from "@scheniders/shared";
import { GOOD_NOTE, GREEN_BUTTON, NOTE, WHITE_BUTTON } from "../look";
import { useShop } from "../shop-context";

/** The two agree on the number, or the shop says it is not right and they talk it over. */
export function Settle() {
  const { page, words, tell, chat, busy } = useShop();
  const { balance, settled, differs, today } = page;
  if (page.moves.length === 0) return null;
  const agreed = settled !== null && settled.since === 0 && !differs;
  if (agreed) {
    return (
      <p className={cn(GOOD_NOTE, "flex min-h-14 items-center gap-3 text-[16px]")}>
        <Handshake className="size-6 shrink-0" aria-hidden="true" />
        <span className="flex-1 text-left [unicode-bidi:plaintext]">{words.agreed(words.ago(today, settled.on))}</span>
      </p>
    );
  }
  const talk = chat(words.sayDiffers(page.shop.name, balance));
  return (
    <div className="grid gap-2.5">
      {differs && (
        <div className={cn(NOTE, "flex items-center justify-between gap-3")}>
          <span className="text-left [unicode-bidi:plaintext]">{words.differs}</span>
          {talk && <a href={talk} target="_blank" rel="noreferrer" className={cn(WHITE_BUTTON, "shrink-0 px-4")}><MessageCircle className="size-[18px]" aria-hidden="true" />{words.talk}</a>}
        </div>
      )}
      <div className={cn("grid gap-2.5", !differs && "grid-cols-2")}>
        <button type="button" disabled={busy} onClick={() => void tell({ say: "agree", balance })} className={cn(GREEN_BUTTON, "min-h-14 px-3")}><Check className="size-5" strokeWidth={2.75} aria-hidden="true" />{words.right}</button>
        {!differs && <button type="button" disabled={busy} onClick={() => void tell({ say: "differ", balance })} className={cn(WHITE_BUTTON, "min-h-14 px-3")}><Scale className="size-5" aria-hidden="true" />{words.wrong}</button>}
      </div>
    </div>
  );
}
