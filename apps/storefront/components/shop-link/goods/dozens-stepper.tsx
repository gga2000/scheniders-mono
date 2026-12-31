"use client";

import { useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { cn, toLatinDigits } from "@scheniders/shared";
import type { ShopWords } from "@/lib/shop-link/words";
import { DISPLAY } from "../look";

const STEP = "grid size-12 shrink-0 place-items-center disabled:opacity-30";

/** How many dozens of one good, by tapping or by typing the number. */
export function DozensStepper({ name, dozens, most, words, onDozens }: { name: string; dozens: number; most: number; words: ShopWords; onDozens: (dozens: number) => void }) {
  /** What stands in the box while it is being typed; an empty box is not yet zero. */
  const [typed, setTyped] = useState<string | null>(null);
  const type = (raw: string) => {
    const digits = toLatinDigits(raw).replace(/\D/g, "").slice(0, 4);
    const many = Math.min(Number(digits), most);
    setTyped(digits === "" ? "" : String(many));
    if (many > 0) onDozens(many);
  };
  const shown = typed ?? String(dozens);
  return (
    <div className="flex min-h-12 items-center rounded-[15px] shadow-[inset_0_0_0_2px_#1f7a4a]">
      <button type="button" aria-label={words.less(name)} onClick={() => onDozens(dozens - 1)} className={STEP}>
        {dozens === 1 ? <Trash2 className="size-[18px]" aria-hidden="true" /> : <Minus className="size-5" strokeWidth={2.75} aria-hidden="true" />}
      </button>
      <label className="flex min-w-0 flex-1 items-baseline justify-center gap-1">
        <input
          type="text" inputMode="numeric" aria-label={words.howMany(name)} value={shown}
          onFocus={(e) => e.target.select()} onChange={(e) => type(e.target.value)}
          onBlur={() => { if (typed === "" || typed === "0") onDozens(0); setTyped(null); }}
          style={{ width: `${Math.max(1, shown.length) + 0.3}ch` }}
          className={cn("bg-transparent text-center text-[22px] font-bold leading-none outline-none", DISPLAY)}
        />
        <span className="text-[13px] font-bold">{words.dozenWord(dozens)}</span>
      </label>
      <button type="button" aria-label={words.more(name)} disabled={dozens >= most} onClick={() => onDozens(dozens + 1)} className={STEP}>
        <Plus className="size-5" strokeWidth={2.75} aria-hidden="true" />
      </button>
    </div>
  );
}
