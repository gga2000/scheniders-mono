"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ClipboardList, Repeat, Search } from "lucide-react";
import { normalizeArabic } from "@scheniders/shared/arabic-search";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { useWholesalePress } from "@/hooks/use-wholesale";
import { WHOLESALE_WORDS } from "@scheniders/shared/wholesale-words";
import { lateOf } from "@/lib/wholesale/account-view";
import { fillHeard, type HeardList } from "@/lib/wholesale/heard-list";
import { answerHeard, doubtOf, dropOddPrices, linesToSave, setHand, setPieces, type ListDraft, type ListRow as Row, type SaveDoubt } from "@/lib/wholesale/list-draft";
import type { Account, Ask, Goods, PayMethod } from "@/lib/wholesale/schemas";
import { piecesText, type T } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { CARD, FIELD, FILL_BUTTON, LINE_BUTTON, NOTE, SAVE_BUTTON } from "../../look";
import { useWholesaleWindow } from "../../window-context";
import { Asked, FootTotal, Frame } from "../frame";
import { WindowShop } from "../pick-shop";
import { HeardNote, type Heard } from "./heard-note";
import { ListFill } from "./list-fill";
import { ListRail } from "./list-rail";
import { ListRow, rowId } from "./list-row";
import { PagePhoto } from "./page-photo";
import { useListDraft, type ListNote } from "./use-list-draft";

interface ListEditorProps {
    account: Account;
    goods: Goods;
    editId?: string;
    asked?: Ask;
    likeLast?: boolean;
    carried?: Record<string, number>;
    onChangeShop: (qty: Record<string, number>) => void;
    onClose: () => void;
}

export function ListEditor({ account, goods, editId, asked: sent, likeLast, carried, onChangeShop, onClose }: ListEditorProps) {
    const { t, language } = useLanguage();
    const { open } = useWholesaleWindow();
    const { press, busy } = useWholesalePress();
    const { shop, plan } = account;
    const list = useListDraft({ account, goods, editId, asked: sent, likeLast, carried });
    const { draft, view, on, editing } = list;
    const [ids] = useState(() => ({ list: crypto.randomUUID(), pay: crypto.randomUUID() }));
    const [method, setMethod] = useState<PayMethod>("cash");
    const [search, setSearch] = useState("");
    /** What the list opens with stands on top, or what was read, in the order of the page; after that nothing moves under the finger. */
    const [onTop, setOnTop] = useState(() => Object.keys(draft.qty).filter((key) => draft.qty[key] > 0));
    const [read, setRead] = useState<Heard | null>(null);
    const heard = list.note.about === "heard" ? read : null;
    /** The photographed page stands beside the rows. */
    const [page, setPage] = useState(false);
    useEffect(() => () => { if (read?.photo) URL.revokeObjectURL(read.photo); }, [read]);
    const [answered, setAnswered] = useState<readonly string[]>([]);
    const [asking, setAsking] = useState<SaveDoubt | null>(null);
    const rail = useRef<HTMLDivElement>(null);
    const closed = useRef(false);

    const change = (next: ListDraft) => { list.change(next); setAsking(null); };
    const takeHeard = (said: HeardList, photo: Blob | null) => {
        const { draft: next, left, filled } = fillHeard(draft, said, view.rows);
        list.fillHeard(next);
        setAsking(null);
        setSearch("");
        setOnTop([...new Set([...filled, ...Object.keys(draft.qty)])]);
        setRead({ filled: filled.length, left, shop: said.shop, photo: photo && URL.createObjectURL(photo) });
        setPage(false);
    };
    const save = async (sure: readonly string[]) => {
        const doubt = doubtOf(view, list.balanceBefore, sure, !!editing);
        setAsking(doubt);
        if (doubt || !view.pieces) return;
        const id = editing?.id ?? ids.list;
        const done = await press((calls) => calls.saveList({
            id, rev: editing?.rev, shop_id: shop.id, lines: linesToSave(draft, view, on), off: view.off, note: draft.note.trim(), due_days: draft.trial ? 0 : draft.dueDays, carrier: draft.carrier, trial: draft.trial, ask_id: sent?.id,
            pay: !editing && view.pay > 0 ? { id: ids.pay, amount: view.pay, method } : null,
        }));
        if (!done) return;
        list.finished();
        open({ kind: "paper", moveId: id, fresh: editing ? "changed" : "new" });
    };
    const answerYes = () => {
        if (!asking) return;
        const sure = [...answered, asking.key];
        setAnswered(sure);
        void save(sure);
    };
    const answerNo = () => {
        if (asking?.about === "price") return change(dropOddPrices(draft, view));
        setAsking(null);
        if (asking?.about === "heard") {
            setSearch("");
            // The row may be hidden by the search until the next frame.
            return requestAnimationFrame(() => document.getElementById(rowId(asking.rows[0].key))?.scrollIntoView({ behavior: "smooth", block: "center" }));
        }
        document.getElementById(asking?.about === "off" ? "wholesale-list-off" : "wholesale-list-pay")?.focus();
    };
    /** Back and Escape can both ask for it; it is said once. */
    const close = () => {
        if (closed.current) return;
        closed.current = true;
        if (!editing && !sent && view.pieces) toast.success(t("wholesale.draft.kept", { name: shop.name }), { action: { label: t("wholesale.draft.resume"), onClick: () => open({ kind: "list", shopId: shop.id }) } });
        onClose();
    };

    const shownPage = page ? heard?.photo : null;
    const place = (row: Row) => (onTop.includes(row.key) ? onTop.indexOf(row.key) : onTop.length);
    const asked = normalizeArabic(search).trim().split(/\s+/);
    const rows = view.rows.filter((row) => (row.most > 0 || row.qty > 0) && asked.every((word) => normalizeArabic(`${row.name} ${row.short}`).includes(word)))
        .sort((a, b) => place(a) - place(b));
    return (
        <Frame
            title={editing ? t("wholesale.write.editNo", { no: String(editing.list_no) }) : sent ? t("wholesale.sent.window") : t("wholesale.list.new")} icon={ClipboardList} size="l" onClose={close} bodyClassName="lg:overflow-hidden lg:p-0"
            head={<WindowShop name={shop.name} onChange={editing || sent ? undefined : () => onChangeShop(draft.qty)} />}
            footer={(
                <>
                    <FootTotal words={view.pieces ? piecesText(t, view.pieces) : t("wholesale.write.nothingYet")}><RollingNumber value={view.total} format={formatCount} /></FootTotal>
                    {asking ? <Asked key={asking.key} question={questionOf(t, asking, view)} yes={t("wholesale.write.yesSave")} back={t(WAY_BACK[asking.about])} busy={busy} onYes={answerYes} onBack={answerNo} /> : (
                        <>
                            <button type="button" onClick={() => rail.current?.scrollIntoView({ behavior: "smooth" })} className={cn(FILL_BUTTON, "min-h-14 lg:hidden")}>{t("wholesale.write.payAndDay")}</button>
                            <button type="button" disabled={!view.pieces || busy} onClick={() => void save(answered)} className={cn(SAVE_BUTTON, "max-md:flex-1")}><Check className="size-5" aria-hidden="true" />{editing ? t("wholesale.write.saveEdit") : t("wholesale.write.save")}</button>
                        </>
                    )}
                </>
            )}
        >
            <div className="grid gap-5 lg:h-full lg:max-h-[calc(94dvh-170px)] lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-0">
                <div className="flex min-h-0 flex-col gap-3 lg:py-5 lg:pl-5 lg:pr-1">
                    <div className="lg:pr-4"><ListFill onHeard={takeHeard} /></div>
                    <div className="flex gap-2.5 lg:pr-4">
                        <label className="relative block min-w-0 flex-1">
                            <Search className="pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                            <input type="text" autoComplete="off" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("wholesale.goods.search")} aria-label={t("wholesale.goods.search")} className={cn(FIELD, "ps-11")} />
                        </label>
                        {list.last && !editing && !sent && <button type="button" onClick={() => { list.fillLikeLast(); setAsking(null); }} className={cn(LINE_BUTTON, "min-h-12")}><Repeat className="size-4" aria-hidden="true" />{t("wholesale.write.likeLast")}</button>}
                    </div>
                    {heard && <HeardNote heard={heard} unsure={view.taken.filter((row) => row.heard).length} seen={page} onSee={() => setPage(!page)} onGoBack={() => { list.goBack(); setAsking(null); }} />}
                    {shownPage && <PagePhoto src={shownPage} onClose={() => setPage(false)} className="h-[52dvh] shrink-0 lg:hidden" />}
                    <Notes note={list.note} plan={plan?.agreed_on && plan.still > 0 && !editing ? t("wholesale.plan.onNewList", { amount: formatCount(plan.step), every: WHOLESALE_WORDS[language].every(plan.first_on) }) : null} oldPrices={view.hasOldPrices ? t(sent ? "wholesale.sent.itsPrices" : "wholesale.write.oldPrices") : null} onStartOver={list.startOver} onGoBack={list.goBack} onTodaysPrices={list.todaysPrices} />
                    <div className="min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pr-4">
                        {rows.length ? (
                            <ul className={cn(CARD, "divide-y divide-(--card-border) overflow-hidden")}>
                                {rows.map((row) => <ListRow key={row.key} row={row} bulkDozens={on.settings.bulk_dozens} onPieces={(pieces) => change(setPieces(draft, row, pieces))} onPrice={(price) => change(setHand(draft, row, price))} onRight={() => change(answerHeard(draft, row.key))} />)}
                            </ul>
                        ) : <p className={cn(CARD, "px-6 py-14 text-center font-medium text-muted-foreground")}>{search ? t("wholesale.goods.notFound") : t("wholesale.goods.none")}</p>}
                    </div>
                </div>
                <div ref={rail} className="min-h-0 scroll-mt-4 lg:overflow-y-auto lg:overscroll-contain lg:p-5 lg:pl-3">
                    {shownPage && <PagePhoto src={shownPage} onClose={() => setPage(false)} className="h-full max-lg:hidden" />}
                    <div className={cn(shownPage && "lg:hidden")}><ListRail draft={draft} view={view} before={list.balanceBefore} limit={shop.debt_limit} late={lateOf(account).amount > 0} editing={!!editing} paidWith={list.paidWith} method={method} onMethod={setMethod} onChange={change} /></div>
                </div>
            </div>
        </Frame>
    );
}

const WAY_BACK: Record<SaveDoubt["about"], string> = { heard: "wholesale.read.lookThem", price: "wholesale.write.usualPrice", off: "wholesale.write.fixOff", pay: "wholesale.pay.fixAmount" };

function questionOf(t: T, doubt: SaveDoubt, view: { gross: number; off: number; pay: number }): string {
    if (doubt.about === "pay") return t("wholesale.write.askPay", { amount: formatCount(view.pay), over: formatCount(doubt.over) });
    if (doubt.about === "off") return view.off >= view.gross ? t("wholesale.write.askOffAll", { off: formatCount(view.off) }) : t("wholesale.write.askOff", { off: formatCount(view.off), total: formatCount(view.gross), left: formatCount(view.gross - view.off) });
    if (doubt.about === "heard") return t("wholesale.read.askHeard", { count: doubt.rows.length });
    const { row, more } = doubt;
    const why = row.doubt === "cost" ? t("wholesale.write.askCost", { name: row.short, price: formatCount(row.price), cost: formatCount(row.good.cost ?? 0) })
        : row.doubt === "online" ? t("wholesale.write.askOnline", { name: row.short, price: formatCount(row.price), online: formatCount(row.good.online) })
        : t("wholesale.write.askLow", { name: row.short, price: formatCount(row.price), usual: formatCount(row.usual) });
    return [why, more > 0 && t("wholesale.write.askMore", { count: more }), t("wholesale.write.askRight")].filter(Boolean).join(" ");
}

/** How the list began, what the shelf could not give, and prices from the day it was written. Each with its button. */
function Notes({ note, plan, oldPrices, onStartOver, onGoBack, onTodaysPrices }: { note: ListNote; plan: string | null; oldPrices: string | null; onStartOver: () => void; onGoBack: () => void; onTodaysPrices: () => void }) {
    const { t } = useLanguage();
    const lines: { words: string; button?: string; press?: () => void }[] = [];
    if (note.missing.length) lines.push({ words: t("wholesale.write.missing", { goods: note.missing.map((m) => `${m.name} ${piecesText(t, m.pieces)}`).join(t("wholesale.comma")) }) });
    if (note.about === "resumed") lines.push({ words: t("wholesale.write.resumed"), button: t("wholesale.write.startOver"), press: onStartOver });
    if (note.about === "like" && note.before) lines.push({ words: t("wholesale.write.replaced"), button: t("wholesale.undo"), press: onGoBack });
    if (note.about === "cleared") lines.push({ words: t("wholesale.write.cleared"), button: t("wholesale.undo"), press: onGoBack });
    if (plan) lines.push({ words: plan });
    if (oldPrices) lines.push({ words: oldPrices, button: t("wholesale.write.todaysPrices"), press: onTodaysPrices });
    if (!lines.length) return null;
    return (
        <div className="grid gap-2 lg:mr-4">
            {lines.map(({ words, button, press }) => (
                <div key={words} className={cn(NOTE, "flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-[14px] py-1.5 pl-4 pr-1.5 text-[15px] font-semibold")}>
                    <p className="min-h-9 content-center">{words}</p>
                    {button && <button type="button" onClick={press} className={cn(FILL_BUTTON, "text-inherit")}>{button}</button>}
                </div>
            ))}
        </div>
    );
}
