"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { blockWidth, emWidth } from "@scheniders/sections/looks/t3/mist/letters";
import { COVERED_AT, MIST_H, MIST_W, NOZZLE, useMist } from "@scheniders/sections/looks/t3/mist/mist.client";
import { zain } from "@/app/fonts/zain";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { Art } from "./art";
import { Words } from "./words";

const DROPS = [
    ["rose", "ورد"],
    ["sandalwood", "خشب"],
    ["musk", "مسك"],
    ["lemon", "حمضيات"],
    ["oud", "عود"],
    ["amber", "عنبر"],
] as const;
/** The whole bottle is seen first, then the camera goes in on its label. */
const CLOSER_AT = 750;
/** A name nobody has touched for this long is written. */
const WRITTEN_AFTER = 1300;
/** The camera is on its way back when the pump goes down. */
const SPRAY_AFTER = 550;
const PUMP_DOWN = 170;
/** How long the cloud passes behind Fermi's name. */
const CLOUD = [120, 2300] as const;

/** Its picture did not come: the pump still goes down and the perfume still appears. */
const noMist = () => undefined;

/** The name's size on the label, in the bottle's unit: on one line while that is large enough, else on two. */
export function labelSize(name: string): number {
    const one = 4.75 / emWidth(name);
    return one >= 0.72 || !name.includes(" ") ? Math.min(1.35, one) : Math.min(0.88, 4.75 / blockWidth(name, 2));
}

/**
 * A perfume shop whose bottle carries the merchant's own shop's name (look
 * t3_mist): the camera goes in on the label while they write it, then comes
 * back, the bottle sprays, and the shop's address stands under it.
 */
export function SceneBottle({ live, name, address, onCloud }: {
    live: boolean;
    name: string;
    /** `noon.usefermi.com`, or null until there is a name to make one from. */
    address: string | null;
    /** The bright cloud reaches Fermi's own name on the wall, and has passed it. */
    onCloud: (passing: boolean) => void;
}) {
    const { t } = useLanguage();
    const [close, setClose] = useState(false);
    const [written, setWritten] = useState("");
    const [down, setDown] = useState(false);
    const [perfume, setPerfume] = useState(false);
    const canvas = useRef<HTMLCanvasElement>(null);
    const { load, spray: sprayMist } = useMist(canvas, "/onboarding/signup/mist.webp");
    const timers = useRef<number[]>([]);
    const done = name !== "" && written === name;
    const shown = name || t("signup.look.name");

    useEffect(() => {
        load().catch(noMist);
    }, [load]);
    useEffect(() => {
        if (!live) return;
        const id = window.setTimeout(() => setClose(true), CLOSER_AT);
        return () => window.clearTimeout(id);
    }, [live]);
    useEffect(() => {
        if (!close || name === "") return;
        const id = window.setTimeout(() => setWritten(name), WRITTEN_AFTER);
        return () => window.clearTimeout(id);
    }, [close, name]);

    const spray = useCallback(() => {
        timers.current.forEach((id) => window.clearTimeout(id));
        const later = (run: () => void, ms: number) => window.setTimeout(run, ms);
        setDown(true);
        sprayMist().catch(noMist);
        timers.current = [
            later(() => setDown(false), PUMP_DOWN),
            later(() => setPerfume(true), COVERED_AT),
            later(() => onCloud(true), CLOUD[0]),
            later(() => onCloud(false), CLOUD[1]),
        ];
    }, [onCloud, sprayMist]);
    useEffect(
        () => () => {
            timers.current.forEach((id) => window.clearTimeout(id));
            onCloud(false);
        },
        [onCloud],
    );
    // Once a scene: a name corrected later is only written again.
    const waiting = done && !perfume;
    useEffect(() => {
        if (!waiting) return;
        const id = window.setTimeout(spray, SPRAY_AFTER);
        return () => window.clearTimeout(id);
    }, [waiting, spray]);

    return (
        <div className={cn(zain.variable, "sc-bottle absolute inset-0")}>
            <div className="sc-camera absolute inset-0" data-close={(close && !done) || undefined}>
                <div className="sc-wall absolute top-0">
                    <Art file="bottle-wall.webp" className="inset-0 h-full w-full" />
                </div>
                <div className="sc-wall-end absolute inset-x-0" />
                <div className="sc-box absolute">
                    <Art file="bottle.webp" className="inset-0 h-full w-full" />
                    <button type="button" tabIndex={-1} aria-label="اضغط البخّاخ ويطلعلك عطر" onClick={spray} className="absolute left-[25.7%] top-0 h-[26.2%] w-[48.9%] cursor-pointer">
                        <span className="absolute inset-x-0 top-0 h-[50.5%] overflow-hidden">
                            <span className="sc-pump absolute left-[16.6%] top-[2.86%] h-full w-[66.9%]" data-down={down || undefined}>
                                <Art file="pump.webp" className="inset-0 h-full w-full" />
                            </span>
                        </span>
                    </button>
                    <div className="absolute left-[14.19%] top-[34.26%] flex h-[16.47%] w-[72.43%] flex-col items-center justify-center px-[3%] text-center">
                        <h2 dir="auto" translate="no" className="text-balance leading-none" data-testid="signup-bottle-name" style={{ fontSize: `calc(var(--pu) * ${labelSize(shown).toFixed(2)})` }}>
                            {shown}
                        </h2>
                        <p dir="rtl" aria-hidden="true" className="sc-hint">اضغط البخّاخ ويطلعلك عطر</p>
                    </div>
                    <div dir="rtl" aria-hidden="true" className="absolute left-[11.6%] top-[53.2%] w-[77.6%] text-center">
                        <p className="sc-ask">شنو تحب تشم؟</p>
                        <div className="sc-drops flex flex-wrap justify-center">
                            {DROPS.map(([id, label]) => (
                                <span key={id} className="flex w-1/3 flex-col items-center">
                                    <span className="sc-drop relative aspect-square w-[82%]">
                                        <Art file={`drop-${id}.webp`} className="inset-0 h-full w-full" />
                                    </span>
                                    <span className="sc-drop-name" style={{ fontSize: `calc(var(--pu) * ${Math.min(0.38, 1.4 / emWidth(label)).toFixed(3)})` }}>{label}</span>
                                </span>
                            ))}
                        </div>
                    </div>
                </div>
                <canvas ref={canvas} width={MIST_W} height={MIST_H} aria-hidden="true" className="sc-mist pointer-events-none absolute" style={{ transformOrigin: `${NOZZLE.x * 100}% ${NOZZLE.y * 100}%` }} />
                <div className="sc-perfume absolute inset-0" data-on={perfume || undefined}>
                    <Words file="perfume" x="100% - var(--u) * 23" y={139} />
                </div>
            </div>
            {done && address !== null && (
                <p dir="ltr" className="sc-address absolute inset-x-0 truncate text-center font-sans font-semibold">
                    {address}
                </p>
            )}
        </div>
    );
}
