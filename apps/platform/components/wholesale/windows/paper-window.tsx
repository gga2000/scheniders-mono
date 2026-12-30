"use client";

import { useRef, type ComponentType, type ReactNode } from "react";
import { Boxes, CircleCheck, ClipboardList, MessageCircle, NotebookText, Package, Pencil, Printer, ReceiptText, Store, Trash2, Undo2 } from "lucide-react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import { useMerchantName } from "@/hooks/use-merchant-name";
import { useWholesalePaper } from "@/hooks/use-wholesale";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { cancelledListText, listText, receiptText, whoOf } from "@/lib/wholesale/messages";
import { PAPER } from "@/lib/wholesale/paper-words";
import { printPaper } from "@/lib/wholesale/print-paper";
import type { Paper } from "@/lib/wholesale/schemas";
import { piecesText } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { FILL_BUTTON, LINE_BUTTON, SAVE_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { ListSheet } from "../papers/list-sheet";
import { PAPER_CSS } from "../papers/paper.css";
import { ReceiptSheet } from "../papers/receipt-sheet";
import { useTellShop } from "../use-tell-shop";
import { useWholesaleWindow } from "../window-context";
import { Frame } from "./frame";
import { PaperRoom } from "./paper-room";
import { WindowShop, WindowWaiting } from "./pick-shop";

const WIDE = "min-h-12 w-full";

/** One list or one receipt, to send, print, or put right. */
export function PaperWindow({ moveId, fresh, onClose }: { moveId: string; fresh?: "new" | "changed"; onClose: () => void }) {
    const { t } = useLanguage();
    const read = useWholesalePaper(moveId);
    const paper = read.data;
    const list = paper?.kind !== "pay";
    const title = !paper ? t("wholesale.list")
        : paper.voided ? (list ? t("wholesale.paper.listOut") : t("wholesale.paper.payOut"))
        : fresh === "changed" ? t("wholesale.paper.changed")
        : fresh ? (list ? t("wholesale.paper.listSaved") : t("wholesale.paper.paySaved"))
        : list ? t("wholesale.move.list", { no: String(paper.list_no) }) : t("wholesale.tool.receipt");
    return (
        <Frame title={title} icon={fresh && !paper?.voided ? CircleCheck : list ? ClipboardList : ReceiptText} size="m" onClose={onClose} head={paper && <WindowShop name={paper.shop.name} />}>
            <LoadState read={read} waiting={<WindowWaiting />}>{(data) => <PaperAndTools paper={data} fresh={!!fresh} onClose={onClose} />}</LoadState>
        </Frame>
    );
}

function PaperAndTools({ paper, fresh, onClose }: { paper: Paper; fresh: boolean; onClose: () => void }) {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const merchant = useMerchantName();
    const tell = useTellShop();
    const { cross, busy } = useWholesaleMoves();
    const sheet = useRef<HTMLDivElement>(null);
    const { shop, voided } = paper;
    const list = paper.kind === "list";
    const Sheet = list ? ListSheet : ReceiptSheet;

    const print = () => { if (sheet.current) printPaper(sheet.current, PAPER_CSS, `${merchant} ${list ? `${PAPER.list} ${paper.list_no}` : ""}`.trim()); };
    const send = () => tell(shop, list ? listText(paper, merchant) : receiptText(paper, merchant));
    const waits = list && paper.stage === "pack" && !paper.returned;

    return (
        <PaperRoom paper={<Sheet ref={sheet} paper={paper} merchant={merchant} />}>
            {fresh && list && !voided && <WhatHappened paper={paper} />}
            {!voided && <button type="button" onClick={send} className={cn(SAVE_BUTTON, "w-full px-4")}><MessageCircle className="size-5" aria-hidden="true" />{list ? t("wholesale.paper.send") : t("wholesale.paper.sendReceipt")}</button>}
            {voided && list && <button type="button" onClick={() => tell(shop, cancelledListText(whoOf(shop), paper.list_no ?? 0))} className={cn(SAVE_BUTTON, "w-full px-4")}><MessageCircle className="size-5" aria-hidden="true" />{t("wholesale.lists.tell")}</button>}
            <button type="button" onClick={print} className={cn(LINE_BUTTON, WIDE)}><Printer className="size-4" aria-hidden="true" />{t("wholesale.paper.print")}</button>
            <QuietLink href={`/wholesale/shops/${shop.id}`} onClick={onClose} className={cn(LINE_BUTTON, WIDE)}><Store className="size-4" aria-hidden="true" />{t("wholesale.paper.openShop")}</QuietLink>
            {mayWrite && (
                <div className="flex gap-2.5 *:flex-1">
                    {waits && !voided && <Tool icon={Pencil} busy={busy} onClick={() => open({ kind: "list", shopId: shop.id, editId: paper.id })}>{t("wholesale.tool.edit")}</Tool>}
                    {waits && !voided && <Tool icon={Trash2} busy={busy} onClick={() => void cross(paper, true)}>{t("wholesale.tool.cancel")}</Tool>}
                    {voided && list && <Tool icon={Undo2} busy={busy} onClick={() => void cross(paper, false)}>{t("wholesale.tool.listBack")}</Tool>}
                    {!voided && list && !waits && <Tool icon={Undo2} busy={busy} onClick={() => open({ kind: "back", shopId: shop.id })}>{t("wholesale.paper.goodsBack")}</Tool>}
                    {!voided && !list && <Tool icon={Undo2} busy={busy} onClick={() => open({ kind: "fix", shopId: shop.id, move: paper })}>{t("wholesale.tool.fix")}</Tool>}
                </div>
            )}
        </PaperRoom>
    );
}

function Tool({ icon: Icon, busy, onClick, children }: { icon: ComponentType<{ className?: string }>; busy: boolean; onClick: () => void; children: ReactNode }) {
    return <button type="button" disabled={busy} onClick={onClick} className={FILL_BUTTON}><Icon className="size-4" />{children}</button>;
}

/** What saving the list did by itself: the shelf, the account, the desk. */
function WhatHappened({ paper }: { paper: Paper }) {
    const { t } = useLanguage();
    const { name } = paper.shop;
    const lines: [ComponentType<{ className?: string }>, string][] = [
        [Boxes, t("wholesale.paper.didStock", { pieces: piecesText(t, paper.lines.reduce((sum, l) => sum + l.qty, 0)) })],
        [NotebookText, paper.after > 0 ? t("wholesale.paper.didAccount", { name, amount: formatCount(paper.after) }) : paper.after < 0 ? t("wholesale.paper.didHis", { name, amount: formatCount(-paper.after) }) : t("wholesale.paper.didClean", { name })],
        [Package, t("wholesale.paper.didPack")],
    ];
    return <ul className="mb-1 grid gap-3">{lines.map(([Icon, words]) => <li key={words} className="flex items-start gap-3 text-[15px] font-semibold leading-relaxed text-foreground"><Icon className="mt-0.5 size-5 shrink-0 text-[#1f7a4a]" /><span className="[unicode-bidi:plaintext]">{words}</span></li>)}</ul>;
}
