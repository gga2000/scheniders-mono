"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ReceiptText } from "lucide-react";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { useWholesalePress } from "@/hooks/use-wholesale";
import { useUnfinishedBill } from "@/hooks/use-wholesale-drafts";
import { askBefore, billToDraft, billToSave, dropLine, fillBill, lineOfGood, lineOfNew, newBill, setLine, viewBill, type BillAsk, type BillDraft, type DraftLine } from "@/lib/wholesale/bill-draft";
import { billMoney } from "@/lib/wholesale/bill-money";
import type { HeardBill } from "@/lib/wholesale/heard-bill";
import type { Bill, Goods, Sides } from "@/lib/wholesale/schemas";
import { piecesText, type T } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { CARD, DISPLAY, FILL_BUTTON, NOTE, SAVE_BUTTON } from "../../look";
import { useWholesaleWindow } from "../../window-context";
import { Asked, FootTotal, Frame } from "../frame";
import { PagePhoto } from "../list/page-photo";
import { BillEmpty } from "./bill-empty";
import { BillFill } from "./bill-fill";
import { BillRail } from "./bill-rail";
import { BILL_COLUMNS, BillRow, billRowId } from "./bill-row";
import { GoodSearch } from "./good-search";
import { PaperNote, type BillPaper } from "./paper-note";

/** The supplier's bill becomes stock: its lines, what it took to bring them, and what each piece cost at his door. */
export function BillEditor({ goods, sides, editing, onClose }: { goods: Goods; sides: Sides; editing?: Bill; onClose: () => void }) {
    const { t } = useLanguage();
    const { open } = useWholesaleWindow();
    const { press, busy } = useWholesalePress();
    const { bill: unfinished, keepBill } = useUnfinishedBill();
    const [ids] = useState(() => ({ bill: crypto.randomUUID(), pay: crypto.randomUUID() }));
    const [draft, setDraft] = useState(() => (editing ? billToDraft(editing) : unfinished ?? newBill(sides.today, sides.rate)));
    const [resumed, setResumed] = useState(!editing && !!unfinished?.lines.length);
    const [paper, setPaper] = useState<(BillPaper & { before: BillDraft }) | null>(null);
    const [seen, setSeen] = useState(false);
    /** The whole draft was changed at once, so its fields start again from it. */
    const [round, setRound] = useState(0);
    useEffect(() => () => { if (paper) URL.revokeObjectURL(paper.url); }, [paper]);
    const [sure, setSure] = useState<readonly BillAsk["about"][]>([]);
    const [asking, setAsking] = useState<BillAsk | null>(null);
    const rail = useRef<HTMLDivElement>(null);
    const view = viewBill(draft, goods.items);

    const change = (next: BillDraft) => {
        setDraft(next);
        setAsking(null);
        // A new one is kept on this device after every change, so nothing typed is lost with the window.
        if (!editing) keepBill(next.lines.length || next.supplier ? next : null);
    };
    const add = (line: DraftLine) => change({ ...draft, lines: [...draft.lines, line] });
    const replace = (next: BillDraft) => { setRound(round + 1); setResumed(false); setSeen(false); setSure([]); change(next); };
    const startOver = () => { setPaper(null); replace(newBill(sides.today, sides.rate)); };
    const takeBack = () => {
        if (!paper) return;
        setPaper(null);
        replace(paper.before);
        toast.success(t("wholesale.readBill.took"));
    };
    const takeHeard = (heard: HeardBill, { kind, file }: { kind: BillPaper["kind"]; file: Blob }) => {
        setPaper({ kind, url: URL.createObjectURL(file), lines: heard.lines.length, dirhams: heard.currency === "aed", otherMoney: heard.currency === null, before: draft });
        replace(fillBill(draft, heard, goods.items, sides.today, () => crypto.randomUUID()));
    };
    const save = async (yes: readonly BillAsk["about"][]) => {
        const ask = askBefore(view, yes);
        setAsking(ask);
        if (ask || !view.ready) return;
        const done = await press((calls) => calls.saveBill(billToSave(draft, view, ids, editing)));
        if (!done) return;
        if (!editing) keepBill(null);
        open({ kind: "billed", billId: ids.bill, fresh: editing ? "changed" : "new" });
    };
    const answerYes = () => {
        if (!asking) return;
        const now = [...sure, asking.about];
        setSure(now);
        void save(now);
    };
    const answerNo = () => {
        setAsking(null);
        if (asking?.about === "total") return rail.current?.querySelector<HTMLElement>("#wholesale-bill-total")?.focus();
        const row = asking?.about === "read" ? asking.rows[0] : asking?.row;
        if (row) document.getElementById(billRowId(row.id))?.scrollIntoView({ behavior: "smooth", block: "center" });
    };

    const photo = paper?.kind === "photo" && seen ? paper.url : null;
    const missing = missingFrom(t, draft, view.ready);
    return (
        <Frame
            title={t(editing ? "wholesale.bill.titleEdit" : "wholesale.bill.title")} icon={ReceiptText} size="l" onClose={onClose} bodyClassName="lg:overflow-hidden lg:p-0"
            footer={(
                <>
                    <FootTotal words={view.pieces ? t("wholesale.bill.atDoor", { pieces: piecesText(t, view.pieces) }) : t("wholesale.bill.nothingYet")}><RollingNumber value={view.atDoor} format={formatCount} /></FootTotal>
                    {asking ? <Asked key={asking.about} question={questionOf(t, asking, draft)} yes={t("wholesale.bill.yesSave")} back={t(WAY_BACK[asking.about])} busy={busy} onYes={answerYes} onBack={answerNo} /> : (
                        <>
                            {missing ? <p className="text-[15px] font-semibold text-muted-foreground max-md:w-full">{missing}</p> : view.dearer > 0 && <p role="status" className={cn("text-lg font-bold text-foreground [unicode-bidi:plaintext] max-md:w-full max-md:text-base", DISPLAY)}>{t("wholesale.bill.dearer", { percent: view.dearer })}</p>}
                            <button type="button" onClick={() => rail.current?.scrollIntoView({ behavior: "smooth" })} className={cn(FILL_BUTTON, "min-h-14 lg:hidden")}>{t("wholesale.bill.costsAndDay")}</button>
                            <button type="button" disabled={!view.ready || busy} onClick={() => void save(sure)} className={cn(SAVE_BUTTON, "max-md:flex-1")}><Check className="size-5" aria-hidden="true" />{t(editing ? "wholesale.write.saveEdit" : "wholesale.bill.save")}</button>
                        </>
                    )}
                </>
            )}
        >
            <div className="grid gap-5 lg:h-full lg:max-h-[calc(94dvh-170px)] lg:grid-cols-[minmax(0,1fr)_372px] lg:grid-rows-[minmax(0,1fr)] lg:gap-0">
                <div className="flex min-h-0 min-w-0 flex-col gap-3 lg:overflow-y-auto lg:overscroll-contain lg:py-5 lg:pl-5 lg:pr-4">
                    <div className="flex items-start gap-2.5 max-md:flex-col max-md:items-stretch">
                        <BillFill onHeard={takeHeard} />
                        <GoodSearch
                            goods={goods.items} placeholder={t("wholesale.bill.search")}
                            onGood={(good) => add(lineOfGood(crypto.randomUUID(), good))} onNew={(name) => add(lineOfNew(crypto.randomUUID(), name))} onOther={(name) => add({ ...lineOfNew(crypto.randomUUID(), name), as: "other" })}
                        />
                    </div>
                    {resumed && <div className={cn(NOTE, "flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-[14px] py-1.5 pl-4 pr-1.5 text-[15px] font-semibold")}><p>{t("wholesale.bill.resumed")}</p><button type="button" onClick={startOver} className={cn(FILL_BUTTON, "text-inherit")}>{t("wholesale.write.startOver")}</button></div>}
                    {paper && <PaperNote paper={paper} unsure={view.rows.filter((row) => row.doubt).length} seen={seen} onSee={() => setSeen(!seen)} onGoBack={takeBack} />}
                    {photo && <PagePhoto src={photo} onClose={() => setSeen(false)} className="h-[52dvh] shrink-0 lg:hidden" />}
                    {view.rows.length ? (
                        <div className={cn(CARD, "shrink-0 overflow-hidden")}>
                            <div aria-hidden="true" className={cn(BILL_COLUMNS, "border-b border-(--card-border) px-4 py-2.5 text-right text-[13px] font-semibold text-muted-foreground max-md:hidden")}><span /><span /><span>{t("wholesale.bill.pieces")}</span><span>{t("wholesale.bill.unit")}</span><span>{t("wholesale.bill.landed")}</span><span /></div>
                            <ul className="divide-y divide-(--card-border)">
                                {view.rows.map((row) => <BillRow key={row.id} row={row} currency={draft.currency} goods={goods.items} onChange={(one) => change(setLine(draft, row.id, one))} onDrop={() => drop(row.id)} />)}
                            </ul>
                        </div>
                    ) : <BillEmpty />}
                </div>
                <div ref={rail} className="min-h-0 scroll-mt-4 lg:overflow-y-auto lg:overscroll-contain lg:p-5 lg:pl-1">
                    {photo && <PagePhoto src={photo} onClose={() => setSeen(false)} className="h-full max-lg:hidden" />}
                    <div className={cn(photo && "lg:hidden")}><BillRail key={round} draft={draft} view={view} today={sides.today} suppliers={sides.suppliers} paid={!!editing?.pays.length} editing={!!editing} onChange={change} /></div>
                </div>
            </div>
        </Frame>
    );

    function drop(id: string) {
        const was = draft;
        const line = draft.lines.find((one) => one.id === id);
        change(dropLine(draft, id));
        if (line && (line.qty || line.unit)) toast.success(t("wholesale.bill.dropped", { name: line.name }), { action: { label: t("wholesale.undo"), onClick: () => change(was) } });
    }
}

const WAY_BACK: Record<BillAsk["about"], string> = { read: "wholesale.read.lookThem", total: "wholesale.bill.fixTotal", over: "wholesale.bill.lookIt" };

/** The one thing still needed before it can be saved. */
function missingFrom(t: T, draft: BillDraft, ready: boolean): string | null {
    if (ready || !draft.lines.length) return null;
    if (draft.lines.some((line) => !line.qty || !line.unit || !line.name.trim())) return t("wholesale.bill.needNumbers");
    if (!draft.supplier.trim()) return t("wholesale.bill.needSupplier");
    return t("wholesale.bill.needRate");
}

function questionOf(t: T, ask: BillAsk, draft: BillDraft): string {
    if (ask.about === "read") return t("wholesale.read.askHeard", { count: ask.rows.length });
    if (ask.about === "total") return t("wholesale.bill.askTotal", { sum: billMoney(ask.sum, draft.currency), total: billMoney(ask.total, draft.currency) });
    return [t("wholesale.bill.askOver", { name: ask.row.name, landed: formatCount(ask.row.landed), online: formatCount(ask.row.overOnline ?? 0) }), ask.more > 0 && t("wholesale.write.askMore", { count: ask.more })].filter(Boolean).join(" ");
}
