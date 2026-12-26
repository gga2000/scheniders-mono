"use client";

import { useState, type CSSProperties } from "react";
import Image from "next/image";
import { Loader2, Lock } from "lucide-react";
import { FERMI_DISPLAY } from "@/app/fonts/baloo";
import { useReducedMotion } from "@/components/first-run/film";
import type { LookTag } from "@/components/store-looks/look-card";
import { useSay } from "@/components/store-looks/use-say";
import { useLanguage } from "@/hooks/use-language";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import { cn } from "@/lib/utils";

/**
 * One of the three looks on the guide's look card: the top of its shop's
 * real front page, as tall as the card has room for, and its name under it.
 * A mouse over it walks down that page, as on the wall (look-card.tsx), to
 * the page's end. Needs looks.css, which the card brings.
 */
export function GuideLookTile({ look, tag, locked, putting, onOpen, onNear }: {
    look: WallLook;
    tag: LookTag | null;
    /** The shop's plan opens it to look at, not to choose. */
    locked: boolean;
    /** It is being put on the shop now. */
    putting: boolean;
    onOpen: (look: WallLook) => void;
    /** A mouse came near: the window a look opens in can start to download. */
    onNear: () => void;
}) {
    const { t } = useLanguage();
    const say = useSay();
    const still = useReducedMotion();
    /** The rest of the page is a second, longer picture: asked for only once a mouse is on it. */
    const [walk, setWalk] = useState<"no" | "coming" | "ready">("no");
    const [over, setOver] = useState(false);
    const near = () => {
        onNear();
        setWalk((was) => (was === "no" ? "coming" : was));
    };
    const name = say(look.name_i18n);
    const said = tag && t(`looks.tag.${tag}`);
    const down = over && walk === "ready" && !still;
    // Down slowly, as one reads a page, and back up at once: the wall's pace
    // (looks.css, .look-walk). Said here, on the picture itself: the app's
    // rule for every element (app/globals.css) outweighs any transition class.
    const walking: CSSProperties = {
        transform: down ? "translateY(calc(-100% + 100cqh))" : "none",
        transition: down ? "transform 4.5s cubic-bezier(0.35, 0, 0.3, 1)" : "transform 0.5s cubic-bezier(0.3, 0, 0.2, 1)",
    };

    return (
        <button
            type="button"
            aria-label={[t("looks.card.open", { name }), said].filter(Boolean).join("، ")}
            data-look={look.id}
            data-locked={locked || undefined}
            data-testid="merchant-guide-look-tile"
            onPointerEnter={(event) => {
                near();
                // A finger's tap opens the look: only a mouse walks down the page.
                if (event.pointerType === "mouse") setOver(true);
            }}
            onPointerLeave={() => setOver(false)}
            onFocus={(event) => {
                near();
                if (event.currentTarget.matches(":focus-visible")) setOver(true);
            }}
            onBlur={() => setOver(false)}
            onClick={() => onOpen(look)}
            className="flex min-h-0 min-w-0 flex-col rounded-[22px]"
        >
            <span
                className="relative block aspect-[560/760] w-full overflow-hidden rounded-[22px] shadow-[0_18px_30px_-22px_rgb(29_23_21/0.67)] [container-type:size] md:aspect-auto md:min-h-0 md:flex-1"
                style={{ background: look.ground }}
            >
                <Image src={look.picture} alt="" width={560} height={942} unoptimized className="block h-full w-full object-cover object-top" />
                {walk !== "no" && (
                    <Image
                        src={look.long_picture}
                        alt=""
                        width={560}
                        height={942}
                        unoptimized
                        loading="eager"
                        onLoad={() => setWalk("ready")}
                        className="absolute inset-x-0 top-0 h-auto w-full"
                        style={walking}
                    />
                )}
                {said && <span className="look-tag" data-tag={tag}>{said}</span>}
                {locked && (
                    <span className="look-lock">
                        <Lock className="size-4" aria-hidden="true" />
                    </span>
                )}
                {putting && (
                    <span className="absolute inset-0 grid place-content-center justify-items-center gap-2 bg-[#1d1715]/55 px-3 text-center text-[15px] font-semibold text-white">
                        <Loader2 className="size-7 animate-spin" aria-hidden="true" />
                        <bdi>{t("looks.choose.busy")}</bdi>
                    </span>
                )}
            </span>
            <span className={cn(FERMI_DISPLAY, "mt-2.5 block truncate text-center text-[22px] font-bold leading-tight")}>
                <bdi>{name}</bdi>
            </span>
        </button>
    );
}
