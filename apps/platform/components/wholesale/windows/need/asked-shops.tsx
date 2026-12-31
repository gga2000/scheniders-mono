"use client";

import { Check, Plus } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { Asked } from "@/lib/wholesale/need";
import { cn } from "@/lib/utils";
import { Amount } from "../../amount";
import { CARD, DISPLAY, RED_WORDS } from "../../look";
import { ShopName } from "../../shop-name";
import { whyText } from "./ask-why";

interface AskedShopsProps {
    title: string;
    today: string;
    asked: readonly Asked[];
    /** These get a message; pressing one takes it out. The others are put in. */
    chosen?: boolean;
    onPress: (shopId: string) => void;
}

/** Who gets a message, how much is asked of it, and why it was picked. */
export function AskedShops({ title, today, asked, chosen = false, onPress }: AskedShopsProps) {
    const { t, language } = useLanguage();
    return (
        <section className={cn(CARD, "overflow-hidden")}>
            <h2 className={cn("px-4 pb-1 pt-3.5 text-[19px] font-bold text-foreground", DISPLAY)}>{title}</h2>
            <ul className="divide-y divide-(--card-border)">
                {asked.map((one) => (
                    <li key={one.shop.id}>
                        <button type="button" aria-pressed={chosen} onClick={() => onPress(one.shop.id)} className="flex min-h-[70px] w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-foreground/[0.03]">
                            <span aria-hidden="true" className={cn("grid size-8 shrink-0 place-items-center rounded-full", chosen ? "bg-[#1f7a4a] text-white" : "border-2 border-(--card-border) text-muted-foreground")}>{chosen ? <Check className="size-[18px]" strokeWidth={3} /> : <Plus className="size-4" />}</span>
                            <span className="min-w-0 flex-1">
                                <ShopName name={one.shop.name} />
                                <span className={cn("block text-sm font-medium leading-snug [unicode-bidi:plaintext]", one.why === "late" ? RED_WORDS : "text-muted-foreground")}>{whyText(t, language, today, one)}</span>
                            </span>
                            <Amount value={one.amount} className={cn("text-xl font-bold", DISPLAY, chosen ? "text-foreground" : "text-muted-foreground")} />
                        </button>
                    </li>
                ))}
                {!asked.length && <li className="px-4 py-6 text-center text-sm font-medium text-muted-foreground">{t("wholesale.need.nobody")}</li>}
            </ul>
        </section>
    );
}
