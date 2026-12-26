"use client";

import { useState } from "react";
import Image from "next/image";
import type { SentBasket } from "@/lib/orders/basket-list";
import { cn } from "@/lib/utils";

/** The store's page counts who opened it; the team looking at it is not the customer (apps/storefront/lib/quiet-view.ts). */
const quietly = (url: string) => `${url}?sb_quiet=1`;

/** The message in the customer's chat: the link's picture and words, then the team's. WhatsApp's own colours, in both themes. `large` on a phone, where the steps under it need the room: the picture keeps its foot, where the price is. */
export function BasketChatBubble({ basket, large = false }: { basket: SentBasket; large?: boolean }) {
    const [words] = basket.message.split(basket.url);
    const [noPicture, setNoPicture] = useState(false);
    return (
        <div className={cn("rounded-[18px] bg-[#efeae2] dark:bg-[#0b141a]", large ? "p-3" : "p-3.5")}>
            <div className="rounded-[14px] bg-[#d9fdd3] p-1.5 pb-2 text-[#111b21] dark:bg-[#005c4b] dark:text-[#e9edef]">
                <div className="overflow-hidden rounded-[10px] bg-[#c9f0c2] dark:bg-[#025144]">
                    {!noPicture && <Image src={basket.picture} alt="" width={1200} height={630} unoptimized onError={() => setNoPicture(true)} className={cn("w-full bg-black/5 object-cover", large ? "aspect-[1200/500] object-bottom" : "aspect-[1200/630]")} />}
                    <p dir="auto" className={cn("px-[11px] pt-2 font-bold", large ? "text-[15px]" : "text-sm")}>{basket.title}</p>
                    <p dir="auto" className={cn("px-[11px] pb-2.5 text-[#5d6b63] dark:text-[#e9edef]/70", large ? "text-[14px]" : "text-[12.5px]")}>{basket.line}</p>
                </div>
                <p dir="auto" className={cn("px-1.5 pt-1.5 leading-normal", large ? "text-[15px]" : "text-[13.5px]")}>{words}</p>
                <a href={quietly(basket.url)} target="_blank" rel="noreferrer" dir="ltr" className={cn("block truncate px-1.5 text-end text-[#027eb5] hover:underline dark:text-[#53bdeb]", large ? "py-1 text-[14px]" : "text-[12.5px]")}>
                    {basket.url}
                </a>
            </div>
        </div>
    );
}
