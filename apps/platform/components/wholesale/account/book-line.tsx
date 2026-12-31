"use client";

import { Banknote, ClipboardList, HandCoins, NotebookText, Tag, Undo2 } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { effectOf, movesMoney } from "@/lib/wholesale/account-view";
import { agoText } from "@/lib/wholesale/words";
import type { Account, Move } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { Amount } from "../amount";
import { DISPLAY, GREEN_WORDS } from "../look";
import { moveDetail, moveName } from "./move-words";
import { MoveTools } from "./move-tools";

export const BOOK_COLUMNS = "grid grid-cols-[44px_minmax(0,1fr)_96px_130px_104px] items-center gap-3.5 px-[18px] max-lg:grid-cols-[44px_minmax(0,1fr)_92px_118px] max-md:grid-cols-[40px_minmax(0,1fr)_auto]";

const ICON = { list: ClipboardList, pay: Banknote, back: Undo2, open: NotebookText, trial: HandCoins, sold: Tag, tback: Undo2 } as const;

export function BookLine({ account, move, open, onOpen }: { account: Account; move: Move; open: boolean; onOpen: () => void }) {
    const { t } = useLanguage();
    const Icon = ICON[move.kind];
    const effect = effectOf(move);
    const when = agoText(t, account.today, move.day);
    return (
        <li className={open ? "bg-[#ffe9c9] dark:bg-[#3d2d16]" : undefined}>
            <button type="button" aria-expanded={open} onClick={onOpen} className={cn(BOOK_COLUMNS, "min-h-[68px] w-full py-3 text-left", !open && "hover:bg-foreground/[0.03]")}>
                <span className={cn("grid size-11 place-items-center rounded-[14px] max-md:size-10", open ? "bg-white dark:bg-white/10" : move.kind === "pay" && !move.voided ? "bg-[#1f7a4a]/14 text-[#1a7440] dark:text-[#6fd39a]" : "bg-[#f1ebdf] dark:bg-white/[0.08] text-foreground")}><Icon className="size-5" aria-hidden="true" /></span>
                <span className="grid min-w-0">
                    <span className={cn("flex items-center gap-2 text-base font-bold", move.voided ? "text-muted-foreground" : "text-foreground")}>
                        <span className="truncate [unicode-bidi:plaintext]">{moveName(t, move)}</span>
                        {move.voided && <span className="shrink-0 truncate rounded-full bg-[#f1ebdf] dark:bg-white/[0.08] px-2.5 py-0.5 text-[13px]">{move.moved_to ? t("wholesale.move.to", { name: move.moved_to.name }) : t("wholesale.move.void")}</span>}
                    </span>
                    <span className="truncate text-left text-sm font-medium [unicode-bidi:plaintext] text-muted-foreground"><span className="md:hidden">{when}{t("wholesale.comma")}</span>{moveDetail(t, move)}</span>
                </span>
                <span className="text-sm font-medium text-muted-foreground max-md:hidden">{when}</span>
                {movesMoney(move)
                    ? <span className={cn("text-right text-[19px] font-bold", DISPLAY, move.voided ? "text-muted-foreground line-through" : effect < 0 ? GREEN_WORDS : "text-foreground")}><Amount value={effect} sign /></span>
                    : <span className={cn("text-right text-sm font-semibold text-muted-foreground", move.voided && "line-through")}>{t("wholesale.move.notOwed")}</span>}
                <span className="text-right text-[15px] font-semibold tabular-nums text-muted-foreground max-lg:hidden">{move.balance !== null && <Amount value={move.balance} />}</span>
            </button>
            {open && <MoveTools account={account} move={move} />}
        </li>
    );
}
