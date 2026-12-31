"use client";

import { ClipboardCheck, ClipboardList, Pencil, ReceiptText, Store, Trash2, Undo2 } from "lucide-react";
import type { ComponentType } from "react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import type { Account, Move } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { FILL_BUTTON } from "../look";
import { useWholesaleWindow } from "../window-context";

const TOOL = cn(FILL_BUTTON, "bg-white hover:bg-white/75 dark:bg-white/10 dark:hover:bg-white/16");

/** What can be done with one line of the book. */
export function MoveTools({ account, move }: { account: Account; move: Move }) {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const { cross, busy } = useWholesaleMoves();
    const shopId = account.shop.id;
    const tool = (Icon: ComponentType<{ className?: string }>, text: string, onClick: () => void) => <button key={text} type="button" disabled={busy} onClick={onClick} className={TOOL}><Icon className="size-4" />{text}</button>;

    const list = move.kind === "list" || move.kind === "trial";
    /** A list can still change until it leaves, goods come back from it, or its goods on trial are counted. */
    const changes = list && !move.voided && move.stage === "pack" && !move.returned && !move.counted;
    const counted = move.kind === "sold" || move.kind === "tback";
    const holds = account.trial.length > 0;
    const { kind } = move;
    const crossIt = (out: boolean) => { if (kind !== "open") void cross({ ...move, kind }, out); };
    const tools = [
        list && tool(ClipboardList, t("wholesale.tool.seeList"), () => open({ kind: "paper", moveId: move.id })),
        move.kind === "sold" && tool(ReceiptText, t("wholesale.tool.seePaper"), () => open({ kind: "paper", moveId: move.id })),
        move.kind === "pay" && tool(ReceiptText, t("wholesale.tool.receipt"), () => open({ kind: "paper", moveId: move.id })),
        ...(mayWrite ? [
            changes && tool(Pencil, t("wholesale.tool.edit"), () => open({ kind: "list", shopId, editId: move.id })),
            changes && tool(Trash2, t("wholesale.tool.cancel"), () => crossIt(true)),
            move.kind === "trial" && !move.voided && !changes && holds && tool(ClipboardCheck, t("wholesale.count.do"), () => open({ kind: "count", shopId })),
            list && move.voided && tool(Undo2, t("wholesale.tool.listBack"), () => crossIt(false)),
            move.kind === "pay" && !move.voided && tool(Undo2, t("wholesale.tool.fix"), () => open({ kind: "fix", shopId, move })),
            (move.kind === "back" || counted) && !move.voided && tool(Undo2, t("wholesale.tool.wrong"), () => crossIt(true)),
            (move.kind === "back" || counted || (move.kind === "pay" && !move.moved_to)) && move.voided && tool(Undo2, t("wholesale.tool.right"), () => crossIt(false)),
            move.kind === "open" && !move.voided && tool(Pencil, t("wholesale.tool.openAmount"), () => open({ kind: "shop", shopId })),
        ] : []),
        move.voided && move.moved_to && <QuietLink key="moved" href={`/wholesale/shops/${move.moved_to.shop_id}`} className={TOOL}><Store className="size-4" aria-hidden="true" />{t("wholesale.tool.seeAt", { name: move.moved_to.name })}</QuietLink>,
    ].filter(Boolean);
    return (
        <div className="px-[18px] pb-3.5 pl-[76px] max-md:pl-[18px]">
            <div className="flex flex-wrap gap-2">{tools}</div>
            {mayWrite && list && !move.voided && !changes && <p className="pt-2 text-sm font-medium text-muted-foreground">{t(move.counted ? "wholesale.tool.lockedCounted" : move.returned ? "wholesale.tool.lockedReturned" : move.kind === "trial" ? "wholesale.tool.lockedTrial" : "wholesale.tool.lockedLeft")}</p>}
        </div>
    );
}
