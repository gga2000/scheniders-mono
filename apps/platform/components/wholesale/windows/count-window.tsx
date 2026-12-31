"use client";

import { useState } from "react";
import { Check, ClipboardCheck } from "lucide-react";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { useWholesaleAccount } from "@/hooks/use-wholesale";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { countOf } from "@/lib/wholesale/trial-count";
import type { Account, TrialGood } from "@/lib/wholesale/schemas";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../amount";
import { CountBox } from "../count-box";
import { GoodPhoto } from "../good-photo";
import { CARD, DISPLAY, FILL_BUTTON, GREEN_WORDS, SAVE_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { ToggleCard } from "../toggle-card";
import { useWholesaleWindow } from "../window-context";
import { FootTotal, Frame } from "./frame";
import { WindowShop, WindowWaiting } from "./pick-shop";

/** Goods on trial, counted by hand on a visit: what is missing was sold. */
export function CountWindow({ shopId, onClose }: { shopId: string; onClose: () => void }) {
    const { t } = useLanguage();
    const read = useWholesaleAccount(shopId);
    if (read.data) return <Count account={read.data} onClose={onClose} />;
    return <Frame title={t("wholesale.count.title")} icon={ClipboardCheck} onClose={onClose}><LoadState read={read} waiting={<WindowWaiting />}>{() => null}</LoadState></Frame>;
}

const boxId = (good: TrialGood) => `wholesale-count-${good.item_ref}`;

function Count({ account, onClose }: { account: Account; onClose: () => void }) {
    const { t } = useLanguage();
    const { open } = useWholesaleWindow();
    const { cross, press, said, busy } = useWholesaleMoves();
    const { shop, trial: goods } = account;
    const [id] = useState(() => crypto.randomUUID());
    const [left, setLeft] = useState<Record<string, number>>({});
    const [takeBack, setTakeBack] = useState(false);
    const count = countOf(goods, left);

    const set = (good: TrialGood, pieces: number | null) => setLeft((now) => {
        const next = { ...now };
        if (pieces === null) delete next[good.item_ref];
        else next[good.item_ref] = pieces;
        return next;
    });
    const save = async () => {
        const [first] = count.waiting;
        if (first) {
            toast.warning(t("wholesale.count.notYet", { goods: count.waiting.slice(0, NAMED).map((g) => g.name).join(t("wholesale.comma")) }));
            document.getElementById(boxId(first))?.focus();
            return;
        }
        const backs = takeBack ? count.stays : 0;
        const done = await press((calls) => calls.saveCount(id, shop.id, count.items, takeBack));
        if (!done) return;
        if (done.sold) return open({ kind: "paper", moveId: done.sold, fresh: "new", counted: { back: backs, stays: count.stays - backs } });
        onClose();
        const back = done.back;
        if (back) said(t("wholesale.count.allBack"), () => void cross({ id: back, kind: "tback", list_no: null, amount: 0 }, true));
    };

    return (
        <Frame
            title={t("wholesale.count.title")} icon={ClipboardCheck} onClose={onClose} head={<WindowShop name={shop.name} />}
            footer={goods.length > 0 && (
                <>
                    {count.sold > 0 ? <FootTotal words={t("wholesale.count.adds", { pieces: t("wholesale.n.pieces", { count: count.sold }) })}><RollingNumber value={count.value} format={formatCount} /></FootTotal>
                        : <FootTotal words={count.waiting.length === goods.length ? t("wholesale.count.nothingYet") : t("wholesale.count.noneSold")} />}
                    <button type="button" disabled={busy} onClick={() => void save()} className={cn(SAVE_BUTTON, "max-md:w-full", count.waiting.length > 0 && "bg-foreground/[0.09] text-foreground/60 hover:bg-foreground/[0.13]")}><Check className="size-5" aria-hidden="true" />{t("wholesale.count.save")}</button>
                </>
            )}
        >
            {goods.length === 0 ? <p className="py-10 text-center font-medium text-muted-foreground">{t("wholesale.count.none")}</p> : (
                <>
                    <h3 className={cn("text-xl font-bold text-foreground", DISPLAY)}>{t("wholesale.count.what")}</h3>
                    <p className="mt-1 text-[15px] font-medium text-muted-foreground">{t("wholesale.count.how")}</p>
                    <ul className={cn(CARD, "my-4 divide-y divide-(--card-border) px-4")}>
                        {goods.map((good) => <CountRow key={good.item_ref} good={good} left={left[good.item_ref] ?? null} onLeft={(pieces) => set(good, pieces)} />)}
                    </ul>
                    <ToggleCard title={t("wholesale.count.takeBack")} sub={t("wholesale.count.takeBackSub")} on={takeBack} onChange={setTakeBack} />
                </>
            )}
        </Frame>
    );
}

/** How many goods a warning names. */
const NAMED = 3;

function CountRow({ good, left, onLeft }: { good: TrialGood; left: number | null; onLeft: (pieces: number | null) => void }) {
    const { t } = useLanguage();
    const sold = good.pieces - (left ?? good.pieces);
    return (
        <li className="flex flex-wrap items-center gap-x-3 gap-y-2.5 py-3.5 md:gap-x-4">
            <GoodPhoto src={good.image} size={54} />
            <div className="min-w-0 flex-1 basis-40">
                <p title={good.name} className="truncate font-bold text-foreground"><bdi>{good.name}</bdi></p>
                <p className="text-sm font-medium text-muted-foreground">{t("wholesale.count.had", { count: good.pieces, price: formatCount(good.price) })}</p>
            </div>
            <Caps had={good.pieces} left={left} />
            <CountBox
                id={boxId(good)} value={left} most={good.pieces} onChange={onLeft}
                label={t("wholesale.count.leftOf", { name: good.name })} lessLabel={t("wholesale.unit.pieceLess", { name: good.name })} moreLabel={t("wholesale.unit.pieceMore", { name: good.name })}
            />
            <div className="grid w-[104px] justify-items-end text-right max-md:w-auto max-md:flex-1">
                {left === null ? <button type="button" onClick={() => onLeft(good.pieces)} className={cn(FILL_BUTTON, "px-3.5")}>{t("wholesale.count.allThere")}</button>
                    : sold === 0 ? <span className="text-[15px] font-bold text-muted-foreground">{t("wholesale.count.allThere")}</span>
                    : <><span className={cn("text-[17px] font-bold", GREEN_WORDS)}>{t("wholesale.count.sold", { count: sold })}</span><Amount value={sold * good.price} className="text-sm font-semibold text-muted-foreground" /></>}
            </div>
        </li>
    );
}

/** More than this is a bar, not a row of pieces. */
const CAPS_DRAWN = 48;

/** The pieces that were left there, each a little cap; the sold ones go pale. */
function Caps({ had, left }: { had: number; left: number | null }) {
    const stays = left ?? had;
    if (had > CAPS_DRAWN) {
        return <div aria-hidden="true" className={cn("h-3.5 w-[178px] overflow-hidden rounded-full bg-[#ffd29a] max-md:hidden", left === null && "opacity-40")}><i className="block h-full bg-[#3a322c] transition-[width] duration-200 dark:bg-[#8d8076]" style={{ width: `${(stays / had) * 100}%` }} /></div>;
    }
    return (
        <div aria-hidden="true" className={cn("grid w-[178px] grid-cols-12 gap-[3px] max-md:hidden", left === null && "opacity-40")}>
            {Array.from({ length: had }, (_, i) => <i key={i} className={cn("aspect-square rounded-[3px] transition-colors", i < stays ? "bg-[#3a322c] dark:bg-[#a5978a]" : "bg-[#ffb45c]")} />)}
        </div>
    );
}
