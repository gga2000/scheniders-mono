"use client";

import { useEffect, useState } from "react";
import { DoorClosed } from "lucide-react";
import { Shutter } from "@scheniders/ui/shutter";
import { WHOLESALE_WORDS } from "@scheniders/shared/wholesale-words";
import { useLanguage } from "@/hooks/use-language";
import { useNow } from "@/hooks/use-now";
import { useWholesaleGoods, useWholesaleHome } from "@/hooks/use-wholesale";
import { goodKey, goodShort } from "@/lib/wholesale/goods";
import { SHUT_FOR, shutUntil, type ShutFor } from "@/lib/wholesale/shutter";
import type { Home } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { GoodPhoto } from "../good-photo";
import { CHOICE, DISPLAY, NOTE, SAVE_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { useShutter } from "../use-shutter";
import { FootTotal, Frame } from "./frame";
import { WindowWaiting } from "./pick-shop";

/** Hides the prices from every shop while he changes them. It shows what the shops will see before he presses. */
export function ShutterWindow({ onClose }: { onClose: () => void }) {
    const { t } = useLanguage();
    const read = useWholesaleHome();
    if (read.data) return <Drop home={read.data} onClose={onClose} />;
    return <Frame title={t("wholesale.shut.drop")} icon={DoorClosed} size="s" onClose={onClose}><LoadState read={read} waiting={<WindowWaiting />}>{() => null}</LoadState></Frame>;
}

const SHOWN = 6;
/** The goods are seen first, then the shutter falls over them. */
const FALLS_AFTER = 450;

function Drop({ home, onClose }: { home: Home; onClose: () => void }) {
    const { t, language } = useLanguage();
    const { shut, drop, busy } = useShutter();
    const goods = useWholesaleGoods().data?.items ?? [];
    const [pick, setPick] = useState<ShutFor>("half");
    const [down, setDown] = useState(shut !== null);
    const until = shutUntil(pick, useNow());
    const words = WHOLESALE_WORDS[language];
    const label: Record<ShutFor, string> = { half: t("wholesale.shut.half"), hour: t("wholesale.shut.hour"), two: t("wholesale.shut.twoHours"), morning: t("wholesale.shut.morning") };

    useEffect(() => {
        const timer = setTimeout(() => setDown(true), FALLS_AFTER);
        return () => clearTimeout(timer);
    }, []);
    const save = async () => { if (await drop(until)) onClose(); };
    return (
        <Frame
            title={t(shut ? "wholesale.shut.change" : "wholesale.shut.drop")} icon={DoorClosed} size="s" onClose={onClose}
            footer={(
                <>
                    <FootTotal words={<span className="whitespace-normal">{t("wholesale.shut.stays")}</span>} />
                    <button type="button" disabled={busy} onClick={() => void save()} className={cn(SAVE_BUTTON, "max-md:w-full", !shut && "bg-[#d91f36] hover:bg-[#b91429]")}>{t(shut ? "wholesale.shut.save" : "wholesale.shut.drop")}</button>
                </>
            )}
        >
            <div className="grid gap-4">
                <fieldset>
                    <legend className={cn("mb-2.5 text-xl font-bold text-foreground", DISPLAY)}>{t("wholesale.shut.when")}</legend>
                    <div className="grid grid-cols-4 gap-2 max-md:grid-cols-2">
                        {SHUT_FOR.map((one) => <button key={one} type="button" aria-pressed={one === pick} onClick={() => setPick(one)} className={cn(CHOICE, "px-2")}>{label[one]}</button>)}
                    </div>
                </fieldset>
                <figure className="grid gap-2.5">
                    <figcaption className="text-[15px] font-semibold text-muted-foreground">{t("wholesale.shut.sees")}</figcaption>
                    <div className="relative h-[330px] overflow-hidden rounded-[20px] bg-[#fffdf8]">
                        <ul className="grid grid-cols-3 gap-x-3 gap-y-4 px-4 pt-11 text-[#1d1715]">
                            {goods.slice(0, SHOWN).map((good) => (
                                <li key={goodKey(good)} className="grid min-w-0 justify-items-center gap-1.5">
                                    <GoodPhoto src={good.image} size={96} className="bg-[#f1ebdf] dark:bg-[#f1ebdf]" />
                                    <span className="w-full truncate text-center text-sm font-semibold"><bdi>{goodShort(good)}</bdi></span>
                                </li>
                            ))}
                        </ul>
                        <Shutter down={down}>
                            <p className={cn("text-[40px] font-bold leading-tight max-md:text-[34px]", DISPLAY)}>{words.shut}</p>
                            <p role="status" className={cn("mt-2 text-[26px] font-bold text-[#ffd29a] [unicode-bidi:plaintext] max-md:text-[22px]", DISPLAY)}>{words.back(until.toISOString(), home.today)}</p>
                        </Shutter>
                    </div>
                </figure>
                <p className="text-[15px] font-medium leading-relaxed text-muted-foreground">{t("wholesale.shut.what")}</p>
                {!home.shops.some((shop) => shop.link) && <p className={cn(NOTE, "rounded-[14px] px-3.5 py-2.5 text-[15px] font-semibold leading-relaxed")}>{t("wholesale.shut.noLinks")}</p>}
            </div>
        </Frame>
    );
}
