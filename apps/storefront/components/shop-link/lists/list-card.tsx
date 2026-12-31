"use client";

import { Check } from "lucide-react";
import { cn } from "@scheniders/shared";
import type { ShopList } from "@/lib/shop-link/page-data";
import { grouped } from "@/lib/shop-link/words";
import { GoodPictures } from "../good-pictures";
import { CARD, DISPLAY, GREEN, QUIET } from "../look";
import { useShop } from "../shop-context";
import { Steps } from "./steps";

const STEP_OF = { pack: 1, road: 2 } as const;

/** A list the merchant wrote: what is in it, what it costs, and where it is. */
export function ListCard({ list }: { list: ShopList }) {
  const { page, words } = useShop();
  const title = words.list(list.list_no, list.kind === "trial");
  const about = [words.ago(page.today, list.day), list.cartons ? words.cartons(list.cartons) : "", list.off ? words.off(list.off) : ""].filter(Boolean).join("، ");
  return (
    <li className={cn(CARD, "grid gap-4 p-4")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className={cn("text-left text-[20px] font-bold leading-tight", DISPLAY)}>{title}</h2>
          <p className={cn("text-left text-[14px] font-semibold first-letter:uppercase [unicode-bidi:plaintext]", QUIET)}>{about}</p>
        </div>
        <p className={cn("shrink-0 text-[24px] font-bold leading-none", DISPLAY)}>{grouped(list.amount)}</p>
      </div>
      <GoodPictures label={title} goods={list.lines} />
      {list.cut.length > 0 && <p className="rounded-[14px] bg-[#ffe9c9] px-3.5 py-2.5 text-left text-[14px] font-semibold leading-snug text-[#5b3a05] [unicode-bidi:plaintext]">{words.cut(list.cut.map((c) => `${c.name} (${words.pieces(c.missing)})`).join("، "))}</p>}
      {list.stage === "done" ? (
        <p className={cn("flex items-center gap-1.5 text-[15px] font-bold", GREEN)}><Check className="size-[18px]" strokeWidth={3} aria-hidden="true" />{words.steps[3]}</p>
      ) : list.stage && <Steps names={words.steps} at={STEP_OF[list.stage]} />}
    </li>
  );
}
