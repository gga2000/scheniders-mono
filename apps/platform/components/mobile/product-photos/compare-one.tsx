"use client";

import { Loader2, TriangleAlert } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { DrawnTick } from "@scheniders/ui/drawn-tick";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { usePlayApp } from "@/hooks/use-play-app";
import { toast } from "@/hooks/use-toast";
import { BILLING_PAY_PATH } from "@/lib/billing/lock-routes";
import { PhotoEditRefused } from "@/lib/product-photos/edit-calls";
import type { PhotoGroup, ReadyTry } from "@/lib/product-photos/edit-groups";
import type { PhotoBackground, PhotoEditOffer } from "@/lib/product-photos/edits";
import { cn, formatIQD } from "@/lib/utils";
import { CompareStage, type StagePicture } from "./compare-stage";
import { CompareThumbs } from "./compare-thumbs";
import { DISPLAY } from "./display-font";
import { LightSweep } from "./light-sweep";
import { ProSheet } from "./pro-sheet";

/** Long enough to see the tick before the next photo takes the place of this one. */
const TICK_MS = 1100;
/** How many of the others being made show under this one. */
const PEEK = 5;

const MINE = "mine";
const CURRENT = "current";
const MAKING = "making";

const OUTLINED = "min-h-14 rounded-2xl border border-foreground/20 px-3 text-base font-bold leading-tight text-foreground active:bg-foreground/5 disabled:opacity-50";

/** New photos that made their entrance since the app was opened: each makes it once. */
const entered = new Set<string>();

interface CompareOneProps {
    group: PhotoGroup;
    offer: PhotoEditOffer;
    /** The other photos being made or waiting for a choice. */
    others: readonly PhotoGroup[];
    start: PhotoEdits["start"];
    keep: PhotoEdits["keep"];
    /** A new one is being put on its product: this photo stays on the screen until that is told. */
    onDeciding: (deciding: boolean) => void;
    onUsed: (one: ReadyTry) => void;
    onTurnDown: () => void;
}

/** One photo of the merchant beside the new ones made of it: use one, have another made, or leave everything as it is. */
export function CompareOne({ group, offer, others, start, keep, onDeciding, onUsed, onTurnDown }: CompareOneProps) {
    const { t } = useLanguage();
    const inPlayApp = usePlayApp();
    const { ready, state } = group;
    const newest = ready[ready.length - 1];
    /** What there is to see before anything is tapped: the one being made, else the latest. */
    const latest = group.working ? MAKING : (newest?.id ?? MINE);
    const [tapped, setTapped] = useState<{ id: string; over: string } | null>(null);
    const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set(entered));
    const [sheetOpen, setSheetOpen] = useState(false);
    const [starting, setStarting] = useState(false);
    const [keeping, setKeeping] = useState(false);
    const [short, setShort] = useState(false);
    const [used, setUsed] = useState<ReadyTry | null>(null);

    // A tap counts until something newer arrives.
    const shown = tapped?.over === latest ? tapped.id : latest;
    const onShow = ready.find((one) => one.id === shown);
    /** The one the button puts on the product. */
    const toUse = onShow ?? newest;
    const nameOf = (one: ReadyTry, only: string, numbered: string) => (ready.length === 1 ? t(only) : t(numbered, { number: ready.indexOf(one) + 1 }));
    const overNew = group.replaces !== group.original;
    const pictures: StagePicture[] = [
        { id: MINE, url: group.original, label: t("photos.compare.mine"), isNew: false },
        ...(overNew ? [{ id: CURRENT, url: group.replaces, label: t("photos.compare.current"), isNew: false }] : []),
        ...ready.map((one) => ({ id: one.id, url: one.result_url, label: nameOf(one, "photos.compare.new", "photos.compare.newNumber"), isNew: true })),
    ];
    const fee = offer.feeIqd > 0 && offer.freeLeft === 0 ? formatIQD(offer.feeIqd) : null;
    const making = others.filter((other) => other.state === "working");
    const busy = keeping || used !== null;

    const again = async (background: PhotoBackground) => {
        setStarting(true);
        try {
            const refusals = await start([{ productId: group.productId, photo: group.replaces }], background);
            if (refusals.length > 0) toast.error(t(`photos.pro.refused.${refusals[0]}`));
            setSheetOpen(false);
        } catch (error) {
            console.error("[product-photos] another try not started", error);
            toast.error(t("photos.pro.noAnswer"));
        } finally {
            setStarting(false);
        }
    };

    const use = async (one: ReadyTry) => {
        setKeeping(true);
        setShort(false);
        onDeciding(true);
        try {
            await keep(one);
            setTapped({ id: one.id, over: latest });
            setUsed(one);
        } catch (error) {
            onDeciding(false);
            const why = error instanceof PhotoEditRefused ? error.code : null;
            if (why === "wallet") {
                setShort(true);
            } else {
                console.error("[product-photos] new photo not used", error);
                toast.error(t(why ? `photos.pro.refused.${why}` : "photos.pro.noAnswer"));
            }
        } finally {
            setKeeping(false);
        }
    };
    const goOn = useEffectEvent(onUsed);
    useEffect(() => {
        if (!used) return;
        const timer = setTimeout(() => goOn(used), TICK_MS);
        return () => clearTimeout(timer);
    }, [used]);

    const keepOld = (
        <button type="button" onClick={onTurnDown} disabled={busy || starting} className={OUTLINED}>
            {t(overNew ? "photos.compare.keepCurrent" : "photos.compare.keepMine")}
        </button>
    );

    return (
        <>
            <div className="min-h-0 flex-1 overflow-y-auto">
                {/* A set height, not a least one: inside a box that only grows, the square under it measures no height at all. A small phone scrolls. */}
                <div className="flex h-full flex-col gap-3 px-4 *:shrink-0">
                    <div className="grid min-h-60 flex-1 place-items-center [container-type:size]">
                        <CompareStage
                            pictures={pictures}
                            shown={shown === MAKING ? MINE : shown}
                            making={shown === MAKING}
                            entering={onShow !== undefined && !seen.has(onShow.id)}
                            onEntered={() => {
                                for (const { id } of ready) entered.add(id);
                                setSeen(new Set(entered));
                            }}
                        >
                            {used && (
                                <div role="status" className="absolute inset-0 flex animate-fade-in flex-col items-center justify-center gap-4 bg-[#1d1715]/65 text-white">
                                    <span className="grid h-24 w-24 animate-pop-in place-items-center rounded-full bg-[#ffd29a] text-[#1d1715]">
                                        <DrawnTick className="h-12 w-12" />
                                    </span>
                                    <b className={cn(DISPLAY, "text-2xl")}>{t("photos.compare.used")}</b>
                                </div>
                            )}
                        </CompareStage>
                    </div>
                    {state === "ready" && (
                        <CompareThumbs
                            pictures={pictures}
                            shown={shown === MAKING ? null : shown}
                            making={group.working}
                            disabled={busy}
                            onShow={(id) => setTapped(id ? { id, over: latest } : null)}
                        />
                    )}
                </div>
            </div>

            <footer className="mx-auto w-full max-w-xl space-y-2.5 px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3 text-center">
                {state === "ready" && toUse && (
                    <>
                        <p className="text-sm leading-relaxed text-foreground">{t(group.failure ? "photos.compare.failedAgain" : "photos.compare.check")}</p>
                        {short && (
                            <div role="alert" className="flex items-center gap-3 rounded-2xl bg-[var(--card-bg)] py-1.5 pe-1.5 ps-4 text-start text-sm font-medium text-foreground">
                                <span className="min-w-0 flex-1 py-2">{t("photos.pro.refused.wallet")}</span>
                                {!inPlayApp && <QuietLink href={BILLING_PAY_PATH} className="flex h-11 items-center rounded-xl bg-foreground px-4 font-bold text-background">{t("photos.pro.topUp")}</QuietLink>}
                            </div>
                        )}
                        <button
                            type="button"
                            onClick={() => void use(toUse)}
                            disabled={busy || starting || !seen.has(toUse.id)}
                            className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-[#d91f36] text-lg font-bold text-white disabled:opacity-60"
                        >
                            {keeping && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                            {nameOf(toUse, "photos.compare.use", "photos.compare.useNumber")}
                            {fee && <bdi className="rounded-full bg-white/20 px-2.5 text-base">{fee}</bdi>}
                        </button>
                        <div className="grid grid-cols-2 gap-2.5">
                            <button type="button" onClick={() => setSheetOpen(true)} disabled={busy || group.working || group.triesLeft === 0} className={OUTLINED}>
                                {t("photos.compare.again")}
                                <span className="mt-0.5 block text-[13px] font-medium text-[var(--foreground-muted)]">{t("photos.compare.left", { count: group.triesLeft })}</span>
                            </button>
                            {keepOld}
                        </div>
                        <p className="text-[13px] leading-relaxed text-[var(--foreground-muted)]">
                            {fee && `${t("photos.compare.fee", { fee })} `}
                            {t("photos.compare.safe")}
                        </p>
                    </>
                )}
                {state === "working" && (
                    <>
                        {making.length > 0 && (
                            <div aria-hidden className="flex justify-center gap-2">
                                {making.slice(0, PEEK).map((other) => (
                                    <span key={other.key} className="relative h-14 w-14 overflow-hidden rounded-2xl bg-foreground/8">
                                        <ThumbImg src={other.replaces} size={56} alt="" className="h-full w-full object-cover" />
                                        <LightSweep />
                                    </span>
                                ))}
                            </div>
                        )}
                        <p className="pb-4 pt-1 text-base leading-relaxed text-foreground">{t("photos.compare.leave")}</p>
                    </>
                )}
                {state === "failed" && (
                    <>
                        <p role="alert" className="flex items-start justify-center gap-2 text-start text-base leading-relaxed text-foreground">
                            <TriangleAlert className="mt-1 h-5 w-5 shrink-0 text-[#c9252f] dark:text-rose-400" aria-hidden />
                            {t(group.failure === "refused" ? "photos.compare.failedRefused" : "photos.compare.failed")}
                        </p>
                        <div className="grid grid-cols-2 gap-2.5">
                            <button
                                type="button"
                                onClick={() => void again(group.background)}
                                disabled={starting || group.triesLeft === 0}
                                className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-[#d91f36] px-3 text-base font-bold text-white disabled:opacity-60"
                            >
                                {starting && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                                {t("photos.compare.again")}
                            </button>
                            {keepOld}
                        </div>
                    </>
                )}
            </footer>

            {sheetOpen && (
                <ProSheet
                    title={t("photos.compare.again")}
                    picture={<ThumbImg src={group.original} size={208} alt="" className="h-full w-full object-cover" />}
                    offer={offer}
                    open={others.filter((other) => other.state !== "failed").length}
                    chosen={group.background}
                    busy={starting}
                    onMake={(background) => void again(background)}
                    onClose={() => setSheetOpen(false)}
                />
            )}
        </>
    );
}
