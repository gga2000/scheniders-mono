"use client";

import { useEffect, useRef, useState } from "react";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { isStill } from "@/components/orders/flight/card-on-page";
import { playSendOff } from "./play-send-off";
import { MOST_BOXES, VanScene } from "./van-scene";

/**
 * What the dispatch desk shows in place of its empty list right after a run
 * took the last orders off it: the parcels go into the van and it leaves. It
 * sits in the page and holds nothing up; new orders simply replace it.
 */
export function SendOff({ count, waiting = false }: {
    count: number;
    /** The ship window still covers it: nothing to see yet, only its room. */
    waiting?: boolean;
}) {
    const { t } = useLanguage();
    const scene = useRef<SVGSVGElement>(null);
    const boxes = Math.min(MOST_BOXES, count);
    const [loaded, setLoaded] = useState(0);
    const [away, setAway] = useState(false);

    useEffect(() => {
        if (waiting) return;
        if (!scene.current || isStill()) {
            setLoaded(boxes);
            setAway(true);
            return;
        }
        return playSendOff(scene.current, { onBox: setLoaded, onAway: () => setAway(true) });
    }, [boxes, waiting]);

    return (
        <div data-send-off="" className={cn("px-6 pb-10 pt-6 text-center", waiting && "invisible")}>
            <VanScene ref={scene} boxes={boxes} />
            <p className="mt-6 flex items-baseline justify-center gap-2 text-foreground">
                <RollingNumber value={Math.round((count * loaded) / boxes)} duration={0.5} className="text-5xl font-black tracking-tight" />
                <span className="text-lg font-bold">{t("printing.sendOff.onRoad", { count })}</span>
            </p>
            <p
                className={cn("mt-2 text-sm text-muted", away ? "animate-window-in" : "invisible")}
            >
                {t("printing.sendOff.done")}
            </p>
        </div>
    );
}
