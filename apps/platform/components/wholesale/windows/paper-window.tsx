"use client";

import { useRef, type ComponentType, type ReactNode } from "react";
import { Banknote, Boxes, CircleCheck, ClipboardCheck, ClipboardList, HandCoins, MessageCircle, NotebookText, Package, Pencil, Printer, ReceiptText, Store, Tag, Trash2, Undo2 } from "lucide-react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import { useMerchantName } from "@/hooks/use-merchant-name";
import { useWholesalePaper } from "@/hooks/use-wholesale";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { cancelledListText, listText, receiptText, whoOf } from "@/lib/wholesale/messages";
import { paperName } from "@/lib/wholesale/paper-words";
import { printPaper } from "@/lib/wholesale/print-paper";
import type { Paper } from "@/lib/wholesale/schemas";
import { piecesText, type T } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { moveName } from "../account/move-words";
import { FILL_BUTTON, LINE_BUTTON, SAVE_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { ListSheet } from "../papers/list-sheet";
import { PAPER_CSS } from "../papers/paper.css";
import { ReceiptSheet } from "../papers/receipt-sheet";
import { useTellShop } from "../use-tell-shop";
import { useWholesaleWindow, type AfterCount } from "../window-context";
import { Frame } from "./frame";
import { PaperRoom } from "./paper-room";
import { WindowShop, WindowWaiting } from "./pick-shop";

const WIDE = "min-h-12 w-full";

type Fresh = "new" | "changed";

/** One list, count or receipt, to send, print, or put right. */
export function PaperWindow({ moveId, fresh, counted, onClose }: { moveId: string; fresh?: Fresh; counted?: AfterCount; onClose: () => void }) {
    const { t } = useLanguage();
    const read = useWholesalePaper(moveId);
    const paper = read.data;
    return (
        <Frame title={paper ? titleOf(t, paper, fresh) : t("wholesale.list")} icon={fresh && !paper?.voided ? CircleCheck : paper?.kind === "pay" ? ReceiptText : ClipboardList} size="m" onClose={onClose} head={paper && <WindowShop name={paper.shop.name} />}>
            <LoadState read={read} waiting={<WindowWaiting />}>{(data) => <PaperAndTools paper={data} fresh={!!fresh} counted={counted} onClose={onClose} />}</LoadState>
        </Frame>
    );
}

function titleOf(t: T, paper: Paper, fresh: Fresh | undefined): string {
    const { kind } = paper;
    if (paper.voided) return t(kind === "pay" ? "wholesale.paper.payOut" : kind === "sold" ? "wholesale.paper.countOut" : "wholesale.paper.listOut");
    if (fresh === "changed") return t("wholesale.paper.changed");
    if (fresh) return t(kind === "pay" ? "wholesale.paper.paySaved" : kind === "sold" ? "wholesale.paper.countSaved" : "wholesale.paper.listSaved");
    return kind === "pay" ? t("wholesale.tool.receipt") : moveName(t, { kind, list_no: paper.list_no });
}

function PaperAndTools({ paper, fresh, counted, onClose }: { paper: Paper; fresh: boolean; counted?: AfterCount; onClose: () => void }) {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const merchant = useMerchantName();
    const tell = useTellShop();
    const { cross, busy } = useWholesaleMoves();
    const sheet = useRef<HTMLDivElement>(null);
    const { shop, voided, kind } = paper;
    /** Goods left with it: a sale, or on trial. */
    const list = kind === "list" || kind === "trial";
    const Sheet = kind === "pay" ? ReceiptSheet : ListSheet;

    const print = () => { if (sheet.current) printPaper(sheet.current, PAPER_CSS, `${merchant} ${kind === "pay" ? "" : paperName(paper)}`.trim()); };
    const send = () => tell(shop, kind === "pay" ? receiptText(paper, merchant) : listText(paper, merchant));
    const waits = list && paper.stage === "pack" && !paper.returned && !paper.counted;

    return (
        <PaperRoom paper={<Sheet ref={sheet} paper={paper} merchant={merchant} />}>
            {fresh && !voided && kind !== "pay" && <WhatHappened paper={paper} counted={counted} />}
            {!voided && <button type="button" onClick={send} className={cn(SAVE_BUTTON, "w-full px-4")}><MessageCircle className="size-5" aria-hidden="true" />{kind === "pay" ? t("wholesale.paper.sendReceipt") : t("wholesale.paper.send")}</button>}
            {voided && list && <button type="button" onClick={() => tell(shop, cancelledListText(whoOf(shop), paper.list_no ?? 0))} className={cn(SAVE_BUTTON, "w-full px-4")}><MessageCircle className="size-5" aria-hidden="true" />{t("wholesale.lists.tell")}</button>}
            {kind === "sold" && !voided && mayWrite && paper.after > 0 && <button type="button" onClick={() => open({ kind: "pay", shopId: shop.id })} className={cn(LINE_BUTTON, WIDE)}><Banknote className="size-4" aria-hidden="true" />{t("wholesale.pay.take")}</button>}
            <button type="button" onClick={print} className={cn(LINE_BUTTON, WIDE)}><Printer className="size-4" aria-hidden="true" />{t("wholesale.paper.print")}</button>
            <QuietLink href={`/wholesale/shops/${shop.id}`} onClick={onClose} className={cn(LINE_BUTTON, WIDE)}><Store className="size-4" aria-hidden="true" />{t("wholesale.paper.openShop")}</QuietLink>
            {mayWrite && (
                <div className="flex gap-2.5 *:flex-1">
                    {waits && !voided && <Tool icon={Pencil} busy={busy} onClick={() => open({ kind: "list", shopId: shop.id, editId: paper.id })}>{t("wholesale.tool.edit")}</Tool>}
                    {waits && !voided && <Tool icon={Trash2} busy={busy} onClick={() => void cross({ ...paper, kind }, true)}>{t("wholesale.tool.cancel")}</Tool>}
                    {voided && kind !== "pay" && <Tool icon={Undo2} busy={busy} onClick={() => void cross({ ...paper, kind }, false)}>{kind === "sold" ? t("wholesale.tool.right") : t("wholesale.tool.listBack")}</Tool>}
                    {!voided && kind === "sold" && <Tool icon={Undo2} busy={busy} onClick={() => void cross({ ...paper, kind }, true)}>{t("wholesale.tool.wrong")}</Tool>}
                    {!voided && kind === "list" && !waits && <Tool icon={Undo2} busy={busy} onClick={() => open({ kind: "back", shopId: shop.id })}>{t("wholesale.paper.goodsBack")}</Tool>}
                    {!voided && kind === "trial" && !waits && <Tool icon={ClipboardCheck} busy={busy} onClick={() => open({ kind: "count", shopId: shop.id })}>{t("wholesale.count.do")}</Tool>}
                    {!voided && kind === "pay" && <Tool icon={Undo2} busy={busy} onClick={() => open({ kind: "fix", shopId: shop.id, move: paper })}>{t("wholesale.tool.fix")}</Tool>}
                </div>
            )}
        </PaperRoom>
    );
}

function Tool({ icon: Icon, busy, onClick, children }: { icon: ComponentType<{ className?: string }>; busy: boolean; onClick: () => void; children: ReactNode }) {
    return <button type="button" disabled={busy} onClick={onClick} className={FILL_BUTTON}><Icon className="size-4" />{children}</button>;
}

/** What saving it did by itself: the shelf, the account, the desk. */
function WhatHappened({ paper, counted }: { paper: Paper; counted?: AfterCount }) {
    const { t } = useLanguage();
    const { name } = paper.shop;
    const pieces = paper.lines.reduce((sum, l) => sum + l.qty, 0);
    const account = paper.after > 0 ? t("wholesale.paper.didAccount", { name, amount: formatCount(paper.after) }) : paper.after < 0 ? t("wholesale.paper.didHis", { name, amount: formatCount(-paper.after) }) : t("wholesale.paper.didClean", { name });
    const said = (count: number) => t("wholesale.n.pieces", { count });
    const lines: [ComponentType<{ className?: string }>, string][] = paper.kind === "sold" ? [
        [Tag, t("wholesale.paper.didSell", { pieces: said(pieces), amount: formatCount(paper.amount) })],
        [NotebookText, account],
        ...(counted?.back ? [[Boxes, t("wholesale.paper.didBack", { pieces: said(counted.back) })] as [ComponentType<{ className?: string }>, string]] : []),
        ...(counted ? [[HandCoins, counted.stays ? t("wholesale.paper.didStay", { pieces: said(counted.stays) }) : t("wholesale.paper.didEmpty")] as [ComponentType<{ className?: string }>, string]] : []),
    ] : [
        [Boxes, t("wholesale.paper.didStock", { pieces: piecesText(t, pieces) })],
        [NotebookText, paper.kind === "trial" && !paper.paid ? t("wholesale.paper.didTrial") : account],
        [Package, t("wholesale.paper.didPack")],
    ];
    return <ul className="mb-1 grid gap-3">{lines.map(([Icon, words]) => <li key={words} className="flex items-start gap-3 text-[15px] font-semibold leading-relaxed text-foreground"><Icon className="mt-0.5 size-5 shrink-0 text-[#1f7a4a]" /><span className="[unicode-bidi:plaintext]">{words}</span></li>)}</ul>;
}
