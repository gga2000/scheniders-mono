"use client";

import { useState } from "react";
import { Check, DollarSign, Minus, Plus, TriangleAlert } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleGoods } from "@/hooks/use-wholesale";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { goodName } from "@/lib/wholesale/goods";
import { shutAgain } from "@/lib/wholesale/shutter";
import { isFar, RATE, ratePreview, readRate, type RateRow } from "@/lib/wholesale/price-sheet";
import type { Goods } from "@/lib/wholesale/schemas";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../amount";
import { AmountField } from "../amount-field";
import { GoodPhoto } from "../good-photo";
import { CARD, DISPLAY, FILL_BUTTON, GREEN_WORDS, NOTE, RED_WORDS, SAVE_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { ToggleCard } from "../toggle-card";
import { useShutter } from "../use-shutter";
import { FootTotal, Frame } from "./frame";
import { WindowWaiting } from "./pick-shop";

/** Today's dollar: every price before and after it, and then one press. */
export function RateWindow({ onClose }: { onClose: () => void }) {
    const { t } = useLanguage();
    const read = useWholesaleGoods();
    if (read.data) return <Rate goods={read.data} onClose={onClose} />;
    return <Frame title={t("wholesale.rate.title")} icon={DollarSign} onClose={onClose}><LoadState read={read} waiting={<WindowWaiting />}>{() => null}</LoadState></Frame>;
}

/** Where the two hands start when no dollar was ever written. */
const USUAL = 1500;
const HUNDRED = 100;
const ROWS = 40;
const HAND = "grid h-full w-[60px] shrink-0 place-items-center rounded-[18px] text-foreground hover:bg-foreground/[0.07] disabled:text-foreground/25 disabled:hover:bg-transparent";

function Rate({ goods, onClose }: { goods: Goods; onClose: () => void }) {
    const { t } = useLanguage();
    const { press, said, busy } = useWholesaleMoves();
    const { shut, lift, busy: lifting } = useShutter();
    const { usd_rate: last, usd_follow, usd_costs } = goods.settings;
    const [id] = useState(() => crypto.randomUUID());
    const [typed, setTyped] = useState(last ?? 0);
    const [follow, setFollow] = useState(usd_follow);
    const [costs, setCosts] = useState(usd_costs);
    const [steps, setSteps] = useState(1);

    const rate = readRate(typed);
    const bad = typed > 0 && rate === null;
    const now = rate ?? last;
    const { rows, changed, average } = ratePreview(goods, now ?? USUAL, { follow, costs });
    const step = rate !== null && last !== null ? rate - last : 0;
    const ready = rate !== null && (rate !== last || follow !== usd_follow || costs !== usd_costs);

    const nudge = (by: number) => setTyped(Math.max(RATE.least, Math.min(RATE.most, now === null ? USUAL : now + by)));
    const save = async () => {
        if (rate === null || !(await press((calls) => calls.saveRate({ id, from: last, rate, follow, costs })))) return;
        onClose();
        said(t(changed.length ? "wholesale.rate.moved" : "wholesale.rate.saved", { rate: formatCount(rate) }), () => void press((calls) => calls.undoRate(id)));
    };
    /** The new prices are in place before the shops see any. */
    const saveAndLift = async () => {
        if (rate === null || !shut || !(await press((calls) => calls.saveRate({ id, from: last, rate, follow, costs })))) return;
        onClose();
        if (!(await press((calls) => calls.setShutter(null)))) return;
        said(t("wholesale.shut.didLiftNew"), () => void (async () => {
            if (await press((calls) => calls.setShutter(shutAgain(shut.until, new Date())))) await press((calls) => calls.undoRate(id));
        })());
    };
    const liftOnly = async () => {
        onClose();
        await lift();
    };
    const does = !changed.length ? t(last === null ? "wholesale.rate.first" : !ready ? "wholesale.rate.try" : follow ? "wholesale.rate.tooSmall" : "wholesale.rate.stay")
        : t(changed.every((r) => r.after > r.before) ? "wholesale.rate.up" : changed.every((r) => r.after < r.before) ? "wholesale.rate.down" : "wholesale.rate.move", { count: changed.length, average: formatCount(average) });

    return (
        <Frame
            title={t("wholesale.rate.title")} icon={DollarSign} onClose={onClose}
            footer={(
                <>
                    <FootTotal words={does} />
                    {!shut ? (
                        <button type="button" disabled={!ready || busy} onClick={() => void save()} className={cn(SAVE_BUTTON, "max-md:w-full")}><Check className="size-5" aria-hidden="true" />{changed.length ? t("wholesale.rate.save", { count: changed.length }) : t("wholesale.save")}</button>
                    ) : ready ? (
                        <>
                            <button type="button" disabled={busy} onClick={() => void save()} className={cn(FILL_BUTTON, "min-h-14 px-5 max-md:w-full")}>{t("wholesale.shut.keepDown")}</button>
                            <button type="button" disabled={busy} onClick={() => void saveAndLift()} className={cn(SAVE_BUTTON, "max-md:w-full")}><Check className="size-5" aria-hidden="true" />{t("wholesale.shut.liftNew")}</button>
                        </>
                    ) : <button type="button" disabled={bad || lifting} onClick={() => void liftOnly()} className={cn(SAVE_BUTTON, "max-md:w-full")}>{t("wholesale.shut.lift")}</button>}
                </>
            )}
        >
            <div className="mb-4 grid justify-items-center gap-2 text-center">
                <div className="flex h-[70px] w-[290px] items-center rounded-[20px] border border-foreground/60 bg-white dark:bg-white/[0.05]">
                    <button type="button" aria-label={t("wholesale.rate.less")} disabled={rate === RATE.least} onClick={() => nudge(-RATE.step)} className={HAND}><Minus className="size-5" aria-hidden="true" /></button>
                    <AmountField value={typed} onAmount={setTyped} placeholder={formatCount(USUAL)} aria-label={t("wholesale.rate.title")} aria-invalid={bad} className={cn("h-full min-w-0 flex-1 bg-transparent text-center text-[44px] font-bold leading-none text-foreground outline-none placeholder:text-foreground/20", DISPLAY)} />
                    <button type="button" aria-label={t("wholesale.rate.more")} disabled={rate === RATE.most} onClick={() => nudge(RATE.step)} className={HAND}><Plus className="size-5" aria-hidden="true" /></button>
                </div>
                <p role={bad ? "alert" : undefined} className={cn("text-[15px] font-semibold", bad ? RED_WORDS : "text-muted-foreground")}>
                    {bad ? t("wholesale.rate.notOne") : rate === null ? t("wholesale.rate.how") : [t("wholesale.rate.hundred", { amount: formatCount(rate * HUNDRED) }), step ? t(step > 0 ? "wholesale.rate.rose" : "wholesale.rate.fell", { amount: formatCount(Math.abs(step) * HUNDRED) }) : ""].filter(Boolean).join(t("wholesale.comma"))}
                </p>
                {rate !== null && last !== null && isFar(rate, last) && <p role="alert" className={cn(NOTE, "flex items-center gap-2.5 rounded-[14px] px-3.5 py-2.5 text-[15px] font-semibold")}><TriangleAlert className="size-5 shrink-0" aria-hidden="true" /><span>{t("wholesale.rate.far", { last: formatCount(last) })}</span></p>}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
                <ToggleCard title={t("wholesale.rate.follow")} sub={t("wholesale.rate.followSub")} on={follow} onChange={setFollow} />
                <ToggleCard title={t("wholesale.rate.costs")} sub={t("wholesale.rate.costsSub")} on={follow && costs} disabled={!follow} onChange={setCosts} />
            </div>
            {rows.length > 0 && (
                <div className={cn(CARD, "mt-3.5 px-4 py-1")}>
                    <div className={cn(COLUMNS, "border-0 py-2 text-[13px] font-semibold text-muted-foreground max-md:hidden")}>
                        <span /><span /><span className="text-right">{t("wholesale.rate.cost")}</span><span className="text-right">{t("wholesale.rate.price")}</span><span className="text-right">{t("wholesale.rate.earn")}</span>
                    </div>
                    {rows.slice(0, steps * ROWS).map((row) => <PriceRow key={row.key} row={row} />)}
                    {rows.length > steps * ROWS && <div className="border-t border-(--card-border) py-3 text-center"><button type="button" onClick={() => setSteps(steps + 1)} className={FILL_BUTTON}>{t("wholesale.goods.more", { count: rows.length - steps * ROWS })}</button></div>}
                </div>
            )}
        </Frame>
    );
}

const COLUMNS = "grid items-center gap-x-3 border-t border-(--card-border) md:grid-cols-[44px_minmax(0,1fr)_92px_150px_104px]";

function PriceRow({ row: { good, cost, before, after } }: { row: RateRow }) {
    const { t } = useLanguage();
    const name = goodName(good);
    const earn = cost === null ? null : after - cost;
    return (
        <div className={cn(COLUMNS, "py-[7px] [contain-intrinsic-size:auto_58px] [content-visibility:auto] max-md:grid-cols-[44px_minmax(0,1fr)_auto]")}>
            <GoodPhoto src={good.image} size={44} className="max-md:row-span-2" />
            <p title={name} className="truncate text-[15px] font-bold text-foreground"><bdi>{name}</bdi></p>
            <p className="text-right text-[15px] font-medium text-muted-foreground max-md:order-1 max-md:col-start-2 max-md:text-left max-md:text-[13px]">
                {cost === null ? t("wholesale.rate.noCost") : <><span className="md:hidden">{t("wholesale.rate.cost")} </span><Amount value={cost} /></>}
            </p>
            <p className="text-right text-[17px] font-bold text-foreground">
                {after !== before && <s className="mr-2 text-sm font-medium text-muted-foreground"><Amount value={before} /></s>}
                <Amount value={after} className={after !== before ? RED_WORDS : undefined} />
            </p>
            <p className={cn("text-right text-[15px] font-bold max-md:order-2 max-md:text-[13px]", earn === null ? "font-medium text-muted-foreground" : earn < 0 ? RED_WORDS : GREEN_WORDS)}>
                {earn === null ? t("wholesale.rate.noEarn") : <Amount value={earn} sign={earn < 0} />}
            </p>
        </div>
    );
}
