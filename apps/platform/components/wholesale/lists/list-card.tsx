"use client";

import { MessageCircle, PackageCheck, Truck } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useResting } from "@/hooks/use-resting";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { goodKey } from "@/lib/wholesale/goods";
import { onTheRoadText, whoOf } from "@/lib/wholesale/messages";
import { agoText, piecesText } from "@/lib/wholesale/words";
import type { OnTheMove, Stage } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { Amount } from "../amount";
import { CARRIER_ICON, carrierName, carriers } from "../carrier-words";
import { Carton } from "../carton";
import { GoodPhoto } from "../good-photo";
import { DISPLAY, FILL_BUTTON, LINK_BUTTON, MAIN_BUTTON, NOTE } from "../look";
import { Segments } from "../segments";
import { ShopName } from "../shop-name";
import { Stepper } from "../stepper";
import { useTellShop } from "../use-tell-shop";
import { useWholesaleWindow } from "../window-context";

const PICTURES = 5;
const CARTONS_DRAWN = 5;
const MOST_CARTONS = 200;
const WIDE = "w-full";

/** One list on its way: what is in it, its cartons, and the one button that moves it on. */
export function ListCard({ today, list }: { today: string; list: OnTheMove }) {
    const { t } = useLanguage();
    const { open } = useWholesaleWindow();
    const pictures = [...new Map(list.lines.map((l) => [goodKey(l), l])).values()];
    return (
        <article className="relative grid gap-3 rounded-[18px] border border-(--card-border) bg-[#faf7f0] dark:bg-white/[0.03] p-3.5">
            {/* The whole card opens the paper; the buttons lie over it. */}
            <button type="button" aria-label={t("wholesale.lists.open", { no: String(list.list_no) })} onClick={() => open({ kind: "paper", moveId: list.id })} className="absolute inset-0 rounded-[18px]" />
            <div className="pointer-events-none flex items-center justify-between gap-2">
                <ShopName name={list.shop.name} />
                <span className="flex shrink-0 items-center gap-2 text-sm font-semibold tabular-nums text-muted-foreground">{list.kind === "trial" && <TrialPill />}{list.list_no}</span>
            </div>
            <div className="pointer-events-none flex items-end justify-between gap-2">
                <Amount value={list.amount} className={cn("text-[27px] font-bold leading-none text-foreground", DISPLAY)} />
                <span className="text-sm font-semibold text-muted-foreground">{piecesText(t, list.lines.reduce((sum, l) => sum + l.qty, 0))}</span>
            </div>
            <div className="pointer-events-none flex gap-1.5 pb-1.5">
                {pictures.slice(0, PICTURES).map((line) => (
                    <span key={goodKey(line)} title={line.name} className="relative">
                        <GoodPhoto src={line.image} size={44} className="rounded-xl" />
                        <span className="absolute -bottom-1.5 -right-1.5 rounded-lg bg-[#1d1715] px-1.5 text-xs font-bold leading-5 text-white">{line.qty}</span>
                    </span>
                ))}
                {pictures.length > PICTURES && <span className="grid size-11 place-items-center text-sm font-bold text-muted-foreground">+{pictures.length - PICTURES}</span>}
            </div>
            {list.stage === "pack" ? <Packing list={list} /> : list.stage === "road" ? <OnTheRoad list={list} /> : (
                <div className="pointer-events-none flex items-center justify-between text-sm font-medium text-muted-foreground">
                    <span>{agoText(t, today, list.day)}</span>
                    <span className={cn(LINK_BUTTON, "min-h-0")}>{t("wholesale.tool.seeList")}</span>
                </div>
            )}
        </article>
    );
}

/** Goods the shop pays for only once they are sold. */
function TrialPill() {
    const { t } = useLanguage();
    return <span className={cn(NOTE, "rounded-full px-2.5 py-0.5 text-[13px] font-bold")}>{t("wholesale.trial")}</span>;
}

const boxes = (cartons: number) => Array.from({ length: Math.min(cartons, CARTONS_DRAWN) }, (_, i) => i + 1);

/** Moves the list to its next stop, with the way back in the same message. */
function useMoveOn(list: OnTheMove) {
    const { t } = useLanguage();
    const { press, busy, said } = useWholesaleMoves();
    const moveOn = async (stage: Stage, words: string, extra: { cartons?: number; carrier?: OnTheMove["carrier"] } = {}) => {
        const done = await press((calls) => calls.setStage(list.id, { stage, cartons: extra.cartons, carrier: extra.carrier ?? undefined }));
        if (done) said(words, () => void press((calls) => calls.setStage(list.id, { stage: list.stage })));
    };
    return { t, press, busy, moveOn };
}

function Packing({ list }: { list: OnTheMove }) {
    const { mayWrite } = useWholesaleWindow();
    const { t, press, busy, moveOn } = useMoveOn(list);
    const [{ cartons, carrier }, change] = useResting({ cartons: list.cartons ?? 1, carrier: list.carrier ?? "driver" }, (value) => press((calls) => calls.setStage(list.id, value)));
    const drawn = <span className="flex min-w-0 -space-x-4">{boxes(cartons).map((n) => <Carton key={n} className="w-9 shrink-0" />)}</span>;
    if (!mayWrite) return <div className="pointer-events-none">{drawn}</div>;
    return (
        <>
            <div className="relative flex items-center justify-between gap-2">
                {drawn}
                <Stepper
                    value={cartons} lessLabel={t("wholesale.cartons.less")} moreLabel={t("wholesale.cartons.more")}
                    onLess={cartons > 1 ? () => change({ cartons: cartons - 1, carrier }) : null} onMore={cartons < MOST_CARTONS ? () => change({ cartons: cartons + 1, carrier }) : null}
                />
            </div>
            <Segments label={t("wholesale.by")} options={carriers(t)} value={carrier} onPick={(by) => change({ cartons, carrier: by })} className="relative" />
            <button type="button" disabled={busy} onClick={() => void moveOn("road", t("wholesale.did.road", { count: cartons }), { cartons, carrier })} className={cn(MAIN_BUTTON, WIDE, "relative")}><Truck className="size-[18px]" aria-hidden="true" />{t("wholesale.stage.toRoad")}</button>
        </>
    );
}

function OnTheRoad({ list }: { list: OnTheMove }) {
    const { mayWrite } = useWholesaleWindow();
    const { t, busy, moveOn } = useMoveOn(list);
    const tell = useTellShop();
    const cartons = list.cartons ?? 1;
    const By = CARRIER_ICON[list.carrier ?? "driver"];
    return (
        <>
            <div className="pointer-events-none flex h-[68px] items-end justify-center gap-1 overflow-hidden rounded-[14px] border-b-[7px] border-[#1d1715] bg-[#cdbfae] px-2 dark:bg-[#6b6055]">
                {boxes(cartons).map((n) => <Carton key={n} label={`${n}/${cartons}`} className="w-[50px] min-w-0 shrink" />)}
            </div>
            <div className="flex items-center justify-between gap-2">
                <span className="pointer-events-none flex items-center gap-2 text-sm font-semibold text-muted-foreground"><By className="size-[18px]" aria-hidden="true" />{carrierName(t, list.carrier)}</span>
                <button type="button" onClick={() => tell(list.shop, onTheRoadText(whoOf(list.shop), list.list_no, cartons))} className={cn(FILL_BUTTON, "relative")}><MessageCircle className="size-4" aria-hidden="true" />{t("wholesale.lists.tell")}</button>
            </div>
            {mayWrite && <button type="button" disabled={busy} onClick={() => void moveOn("done", t("wholesale.did.done", { no: String(list.list_no) }))} className={cn(MAIN_BUTTON, WIDE, "relative bg-[#1f7a4a] text-white hover:bg-[#186239]")}><PackageCheck className="size-[18px]" aria-hidden="true" />{t("wholesale.stage.toDone")}</button>}
        </>
    );
}
