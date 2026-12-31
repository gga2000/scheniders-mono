"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { cn } from "@scheniders/shared";
import type { CartView } from "@/lib/shop-link/cart";
import { grouped } from "@/lib/shop-link/words";
import { DISPLAY, GREEN_BUTTON, QUIET } from "../look";
import { useShop } from "../shop-context";
import { SendSheet } from "./send-sheet";

/** What it picked so far, what it will owe with it, and the button that sends it. */
export function SendBar({ id, view, trouble, onOpen }: { id: string; view: CartView; trouble: string | null; onOpen: () => void }) {
  const { page, words } = useShop();
  const [open, setOpen] = useState(false);
  if (view.lines.length === 0) return null;
  return (
    <>
      <div className="border-t border-[#e7e5e4]">
        <div className="mx-auto flex max-w-[560px] items-center justify-between gap-3 py-2.5 pl-4 pr-3">
          <div className="min-w-0">
            <p className={cn("text-[28px] font-bold leading-none", DISPLAY)}>{grouped(view.total)}</p>
            <p className={cn("truncate pt-1 text-left text-[13px] font-semibold [unicode-bidi:plaintext]", QUIET)}>{words.dozens(view.dozens)}، {words.after(page.balance + view.total)}</p>
          </div>
          <button type="button" onClick={() => { onOpen(); setOpen(true); }} className={cn(GREEN_BUTTON, "min-h-[52px] shrink-0")}>
            <Send className="size-[18px]" aria-hidden="true" />
            {words.send}
          </button>
        </div>
      </div>
      <SendSheet open={open} id={id} view={view} trouble={trouble} onClose={() => setOpen(false)} />
    </>
  );
}
