"use client";

import { ClipboardList, Pencil, ReceiptText, Store, Trash2, Undo2 } from "lucide-react";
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

    const tools = [
        move.kind === "list" && tool(ClipboardList, t("wholesale.tool.seeList"), () => open({ kind: "paper", moveId: move.id })),
        move.kind === "pay" && tool(ReceiptText, t("wholesale.tool.receipt"), () => open({ kind: "paper", moveId: move.id })),
        ...(mayWrite ? [
            move.kind === "list" && !move.voided && move.stage === "pack" && !move.returned && tool(Pencil, t("wholesale.tool.edit"), () => open({ kind: "list", shopId, editId: move.id })),
            move.kind === "list" && !move.voided && move.stage === "pack" && !move.returned && tool(Trash2, t("wholesale.tool.cancel"), () => void cross(move, true)),
            move.kind === "list" && move.voided && tool(Undo2, t("wholesale.tool.listBack"), () => void cross(move, false)),
            move.kind === "pay" && !move.voided && tool(Undo2, t("wholesale.tool.fix"), () => open({ kind: "fix", shopId, move })),
            move.kind === "back" && !move.voided && tool(Undo2, t("wholesale.tool.wrong"), () => void cross(move, true)),
            (move.kind === "back" || (move.kind === "pay" && !move.moved_to)) && move.voided && tool(Undo2, t("wholesale.tool.right"), () => void cross(move, false)),
            move.kind === "open" && !move.voided && tool(Pencil, t("wholesale.tool.openAmount"), () => open({ kind: "shop", shopId })),
        ] : []),
        move.voided && move.moved_to && <QuietLink key="moved" href={`/wholesale/shops/${move.moved_to.shop_id}`} className={TOOL}><Store className="size-4" aria-hidden="true" />{t("wholesale.tool.seeAt", { name: move.moved_to.name })}</QuietLink>,
    ].filter(Boolean);
    return (
        <div className="px-[18px] pb-3.5 pl-[76px] max-md:pl-[18px]">
            <div className="flex flex-wrap gap-2">{tools}</div>
            {mayWrite && move.kind === "list" && !move.voided && (move.returned || move.stage !== "pack") && <p className="pt-2 text-sm font-medium text-muted-foreground">{move.returned ? t("wholesale.tool.lockedReturned") : t("wholesale.tool.lockedLeft")}</p>}
        </div>
    );
}
