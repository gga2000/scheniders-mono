"use client";

import { useState } from "react";
import { Undo2 } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { Account } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { CARD, DISPLAY, FILL_BUTTON } from "../look";
import { useWholesaleWindow } from "../window-context";
import { BOOK_COLUMNS, BookLine } from "./book-line";

const STEP = 40;

/** Every move of the account, the newest first. Pressing a line opens what can be done with it. */
export function Book({ account }: { account: Account }) {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const [opened, setOpened] = useState<string | null>(null);
    const [steps, setSteps] = useState(1);
    const moves = account.moves.toReversed();
    const shown = moves.slice(0, steps * STEP);
    return (
        <section className={cn(CARD, "overflow-hidden")}>
            <div className="flex min-h-16 items-center justify-between gap-3 px-5 py-2">
                <h2 className={cn("text-[21px] font-bold text-foreground", DISPLAY)}>{t("wholesale.book.title")}</h2>
                {mayWrite && account.lots.length > 0 && <button type="button" onClick={() => open({ kind: "back", shopId: account.shop.id })} className={FILL_BUTTON}><Undo2 className="size-4" aria-hidden="true" />{t("wholesale.back.new")}</button>}
            </div>
            {moves.length === 0 ? (
                <p className="border-t border-(--card-border) px-5 py-7 text-sm font-medium text-muted-foreground">{t("wholesale.book.empty")}</p>
            ) : (
                <>
                    <div aria-hidden="true" className={cn(BOOK_COLUMNS, "border-t border-(--card-border) py-2 text-[13px] font-semibold text-muted-foreground max-md:hidden")}>
                        <span /><span>{t("wholesale.book.move")}</span><span>{t("wholesale.book.when")}</span><span className="text-right">{t("wholesale.book.amount")}</span><span className="text-right max-lg:hidden">{t("wholesale.book.after")}</span>
                    </div>
                    <ul className="divide-y divide-(--card-border) border-t border-(--card-border)">
                        {shown.map((move) => <BookLine key={move.id} account={account} move={move} open={opened === move.id} onOpen={() => setOpened(opened === move.id ? null : move.id)} />)}
                    </ul>
                    {moves.length > shown.length && <div className="border-t border-(--card-border) p-3 text-center"><button type="button" onClick={() => setSteps(steps + 1)} className={FILL_BUTTON}>{t("wholesale.book.more", { count: moves.length - shown.length })}</button></div>}
                    {account.moves_in_all > account.moves.length && moves.length === shown.length && <p className="border-t border-(--card-border) px-5 py-4 text-center text-sm font-medium text-muted-foreground">{t("wholesale.book.older", { count: account.moves_in_all - account.moves.length })}</p>}
                </>
            )}
        </section>
    );
}
