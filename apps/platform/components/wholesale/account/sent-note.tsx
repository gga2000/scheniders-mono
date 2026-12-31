"use client";

import { Smartphone } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { askedPieces, askedTotal } from "@/lib/wholesale/asks";
import type { Account } from "@/lib/wholesale/schemas";
import { piecesText } from "@/lib/wholesale/words";
import { cn } from "@/lib/utils";
import { Amount } from "../amount";
import { MAIN_BUTTON, NOTE } from "../look";
import { useWholesaleWindow } from "../window-context";

/** Lists this shop sent from its own page and that wait for an answer. */
export function SentNote({ asks }: { asks: Account["asks"] }) {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    if (!asks.length) return null;
    return (
        <ul className="grid gap-2.5">
            {asks.map((ask) => (
                <li key={ask.id} className={cn(NOTE, "flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[18px] px-4 py-3")}>
                    <Smartphone className="size-5 shrink-0" aria-hidden="true" />
                    <p className="min-w-0 flex-1 basis-40 text-base font-bold">{t("wholesale.sent.fromIt")}</p>
                    <span className="text-sm font-semibold">{piecesText(t, askedPieces(ask))}</span>
                    <Amount value={askedTotal(ask)} className="text-lg font-bold" />
                    {mayWrite && <button type="button" onClick={() => open({ kind: "list", shopId: ask.shop.id, asked: ask })} className={MAIN_BUTTON}>{t("wholesale.sent.see")}</button>}
                </li>
            ))}
        </ul>
    );
}
