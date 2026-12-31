"use client";

import { useState, type ReactNode } from "react";
import { Eye, NotebookPen, Percent } from "lucide-react";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage } from "@/hooks/use-language";
import { DUE_DAYS, type ListDraft, type ListView } from "@/lib/wholesale/list-draft";
import type { PayMethod } from "@/lib/wholesale/schemas";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../../amount";
import { AmountField } from "../../amount-field";
import { carriers } from "../../carrier-words";
import { CARD, CHOICE, DISPLAY, FIELD, GREEN_WORDS, LINK_BUTTON, RED_WORDS } from "../../look";
import { payMethods } from "../../pay-methods";
import { Segments } from "../../segments";
import { ToggleCard } from "../../toggle-card";

interface ListRailProps {
    draft: ListDraft;
    view: ListView;
    /** What the shop owed before this list, and its limit. */
    before: number;
    limit: number;
    /** Money of it is already past its day. */
    late: boolean;
    editing: boolean;
    paidWith: number;
    method: PayMethod;
    onMethod: (method: PayMethod) => void;
    onChange: (draft: ListDraft) => void;
}

/** The shop's account as this list leaves it, and how it will be paid and carried. */
export function ListRail({ draft, view, before, limit, late, editing, paidWith, method, onMethod, onChange }: ListRailProps) {
    const { t } = useLanguage();
    const [opened, setOpened] = useState(false);
    const [earns, setEarns] = useState(false);
    const { trial } = draft;
    const after = before + view.owed - (editing ? 0 : view.pay);
    const extras = opened || view.off > 0 || !!draft.note;
    const pay = (mode: "half" | "all") => onChange({ ...draft, pay: draft.pay.mode === mode ? { mode: "typed", amount: 0 } : { mode } });
    return (
        <div className="grid gap-5">
            <div className={cn(CARD, "grid gap-2.5 px-5 py-4")}>
                <Line words={before < 0 ? t("wholesale.write.hisBefore") : t("wholesale.write.before")}><Amount value={Math.abs(before)} /></Line>
                <Line words={t(trial ? "wholesale.write.thisTrial" : "wholesale.write.thisList")}><Amount value={view.total} sign={!trial} className={trial ? "text-muted-foreground" : undefined} /></Line>
                {view.off > 0 && <Line words={t("wholesale.write.off")}><Amount value={-view.off} sign className={GREEN_WORDS} /></Line>}
                {editing ? paidWith > 0 && <Line words={t("wholesale.write.paidWith")}><Amount value={paidWith} className={GREEN_WORDS} /></Line> : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor="wholesale-list-pay" className="text-[15px] font-semibold text-muted-foreground">{t("wholesale.write.payNow")}</label>
                        <div className="flex items-center gap-1.5">
                            {view.owed > 0 && (["half", "all"] as const).map((mode) => <button key={mode} type="button" aria-pressed={draft.pay.mode === mode} onClick={() => pay(mode)} className={cn(CHOICE, "px-3")}>{mode === "half" ? t("wholesale.write.half") : t("wholesale.write.all")}</button>)}
                            <AmountField id="wholesale-list-pay" value={view.pay} placeholder="0" onAmount={(amount) => onChange({ ...draft, pay: { mode: "typed", amount } })} className={cn(FIELD, "min-h-11 w-[118px] px-3 text-right font-bold")} />
                        </div>
                    </div>
                )}
                {!editing && view.pay > 0 && <Segments label={t("wholesale.pay.how")} options={payMethods(t)} value={method} onPick={onMethod} />}
                <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-(--card-border) pt-3">
                    <span className="text-base font-bold text-foreground">{after < 0 ? t("wholesale.write.becomesHis") : t("wholesale.write.becomes")}</span>
                    <span className={cn("text-[34px] font-bold leading-none", DISPLAY, after <= 0 ? GREEN_WORDS : after > limit || late ? RED_WORDS : "text-foreground")}><RollingNumber value={Math.abs(after)} format={formatCount} /></span>
                </div>
                <LimitBar before={before - (editing ? 0 : view.pay)} after={after} limit={limit} />
                <p className={cn("text-sm font-medium", after > limit ? cn("font-bold", RED_WORDS) : "text-muted-foreground")}>{after > limit ? t("wholesale.write.overLimit", { over: formatCount(after - limit) }) : t("wholesale.write.underLimit", { limit: formatCount(limit), left: formatCount(limit - Math.max(0, after)) })}</p>
            </div>
            {!editing && <ToggleCard title={t("wholesale.write.trial")} sub={t("wholesale.write.trialSub")} on={trial} onChange={(on) => onChange({ ...draft, trial: on })} />}
            {!trial && <Choice words={t("wholesale.write.when")}>
                <Segments label={t("wholesale.write.when")} value={draft.dueDays} onPick={(dueDays) => onChange({ ...draft, dueDays })} options={DUE_DAYS.map((days) => [days, days === 0 ? t("wholesale.write.noDay") : days === 7 ? t("wholesale.promise.week") : days === 14 ? t("wholesale.promise.twoWeeks") : t("wholesale.write.month")] as const)} />
            </Choice>}
            <Choice words={t("wholesale.by")}><Segments label={t("wholesale.by")} options={carriers(t)} value={draft.carrier} onPick={(carrier) => onChange({ ...draft, carrier })} /></Choice>
            {extras ? (
                <div className={cn("grid gap-3", !trial && "grid-cols-2")}>
                    {!trial && <Choice words={t("wholesale.write.offHow")} as="label"><AmountField id="wholesale-list-off" value={draft.off} placeholder="0" onAmount={(off) => onChange({ ...draft, off })} className={FIELD} /></Choice>}
                    <Choice words={t("wholesale.write.note")} as="label"><input autoComplete="off" maxLength={200} value={draft.note} placeholder={t("wholesale.write.notePlace")} onChange={(e) => onChange({ ...draft, note: e.target.value })} className={FIELD} /></Choice>
                </div>
            ) : <button type="button" onClick={() => setOpened(true)} className={cn(LINK_BUTTON, "justify-self-start no-underline")}>{trial ? <NotebookPen className="size-4" aria-hidden="true" /> : <Percent className="size-4" aria-hidden="true" />}{t(trial ? "wholesale.write.addNote" : "wholesale.write.offOrNote")}</button>}
            <button type="button" aria-pressed={earns} onClick={() => setEarns(!earns)} className={cn(LINK_BUTTON, "justify-self-start text-left no-underline")}>
                <Eye className="size-4 shrink-0" aria-hidden="true" />
                {!earns ? t("wholesale.write.seeEarn") : !view.pieces ? t("wholesale.write.nothingYet") : <span>{t(trial ? "wholesale.write.earnTrial" : "wholesale.write.earn")} <Amount value={view.earn} className={view.earn < 0 ? RED_WORDS : GREEN_WORDS} />{view.noCost > 0 && <small className="block text-sm font-medium text-muted-foreground">{t("wholesale.write.noCost", { count: view.noCost })}</small>}</span>}
            </button>
        </div>
    );
}

function Line({ words, children }: { words: string; children: ReactNode }) {
    return <p className="flex items-baseline justify-between gap-3 text-[15px] font-semibold text-muted-foreground">{words}<b className="text-lg text-foreground">{children}</b></p>;
}

function Choice({ words, as: Tag = "div", children }: { words: string; as?: "div" | "label"; children: ReactNode }) {
    return <Tag className="grid min-w-0 content-start gap-2"><span className="text-[15px] font-bold text-foreground">{words}</span>{children}</Tag>;
}

/** The limit as a bar: what was owed, what this list adds, and in red what goes over. */
function LimitBar({ before, after, limit }: { before: number; after: number; limit: number }) {
    const whole = Math.max(limit, after, 1);
    const old = Math.max(0, Math.min(before, limit, Math.max(0, after)));
    const added = Math.max(0, Math.min(after, limit) - old);
    const over = Math.max(0, after - limit);
    return (
        <div aria-hidden="true" className="flex h-3.5 overflow-hidden rounded-full bg-[#f1ebdf] dark:bg-white/[0.08]">
            {([["old", old, "bg-[#3a322c] dark:bg-[#8d8076]"], ["added", added, "bg-[#ffb45c]"], ["over", over, "bg-[#d91f36]"]] as const).map(([part, money, color]) => <i key={part} className={cn("h-full transition-[width] duration-200", color)} style={{ width: `${(money / whole) * 100}%` }} />)}
        </div>
    );
}
