"use client";

import { useState, type CSSProperties } from "react";
import Image from "next/image";
import { Lock } from "lucide-react";
import { FERMI_DISPLAY } from "@/app/fonts/baloo";
import { useLanguage } from "@/hooks/use-language";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import { cn } from "@/lib/utils";
import { useSay } from "./use-say";

/** What a look is to this shop, said on its picture. */
export type LookTag = "now" | "waiting" | "picked" | "suits";

/** A look on the wall: its shop's real front page, to open and walk around in.
 *  A mouse over it walks down that page. */
export function LookCard({ look, tag, locked, onOpen }: {
    look: WallLook;
    tag: LookTag | null;
    /** The shop's plan opens it to look at, not to choose. */
    locked: boolean;
    onOpen: (look: WallLook) => void;
}) {
    const { t } = useLanguage();
    const say = useSay();
    /** The rest of the page is a second, longer picture: asked for only once a mouse is on it. */
    const [walk, setWalk] = useState<"no" | "coming" | "ready">("no");
    const near = () => setWalk((was) => (was === "no" ? "coming" : was));
    const name = say(look.name_i18n);
    const trade = say(look.made_for_i18n);
    const said = tag && t(`looks.tag.${tag}`);

    return (
        <button
            type="button"
            aria-label={[t("looks.card.open", { name }), trade, said].filter(Boolean).join("، ")}
            data-look={look.id}
            data-locked={locked || undefined}
            onPointerEnter={near}
            onFocus={near}
            onClick={() => onOpen(look)}
            className="look-card block w-full text-start"
        >
            <span className="look-shot" style={{ "--ground": look.ground } as CSSProperties}>
                <Image src={look.picture} alt="" width={560} height={942} unoptimized className="block h-full w-full object-cover object-top" />
                {walk !== "no" && (
                    <Image
                        src={look.long_picture}
                        alt=""
                        width={560}
                        height={942}
                        unoptimized
                        loading="eager"
                        data-ready={walk === "ready" || undefined}
                        onLoad={() => setWalk("ready")}
                        className="look-walk"
                    />
                )}
                {said && <span className="look-tag" data-tag={tag}>{said}</span>}
                {locked && (
                    <span className="look-lock">
                        <Lock className="size-4" aria-hidden="true" />
                    </span>
                )}
            </span>
            <span className={cn(FERMI_DISPLAY, "mt-3 block text-[23px] font-bold leading-tight")}>
                <bdi>{name}</bdi>
            </span>
            <span className="mt-1 block text-[15px] text-(--looks-soft)">
                <bdi>{trade}</bdi>
            </span>
        </button>
    );
}
