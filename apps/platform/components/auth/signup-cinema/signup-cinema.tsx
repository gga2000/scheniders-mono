"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import { balooArabic } from "@/app/fonts/baloo";
import { useReducedMotion } from "@/components/first-run/film";
import { useLanguage } from "@/hooks/use-language";
import { signupShopFilm } from "@/lib/merchant-guide/intro-films";
import type { SignupStep } from "@/lib/signup-draft";
import { cn } from "@/lib/utils";
import type { SceneId } from "./reel";
import { SceneBooks } from "./scene-books";
import { SceneBottle } from "./scene-bottle";
import { SceneCar } from "./scene-car";
import { SceneDesk } from "./scene-desk";
import { SceneFilm } from "./scene-film";
import { SceneGold } from "./scene-gold";
import { SceneOranges } from "./scene-oranges";
import { SceneRoses } from "./scene-roses";
import { SceneTray } from "./scene-tray";
import { useReel, type Layer } from "./use-reel";
import "./signup-cinema.css";

interface SignupCinemaProps {
    step: SignupStep;
    /** What they sell first, once ticked: it picks the shop beside the last question. */
    trade: string | undefined;
    name: string;
    /** `noon.usefermi.com`, or null until there is a name to make one from. */
    address: string | null;
}

/**
 * Beside the sign-up questions on a wide screen: Fermi's best ready shops,
 * one at a time and filling the whole side, cut together with Fermi's own film
 * (Ali, 26 Dec: "replace it with our cinematic videos, and some of the
 * templates shown in a cinematic way", then "Yes, build it in"). What they
 * sell: five shops, then «هذا محلك». The name: written on a perfume bottle's
 * label as they type it. The account: a shop of their own trade, then two more.
 *
 * Each scene is the template's own photos and letters moved by the page, not a
 * recording, so it is sharp and whole in a window of any shape.
 */
export function SignupCinema({ step, trade, name, address }: SignupCinemaProps) {
    const { t } = useLanguage();
    const { off, on, next, started, onRef, nextRef } = useReel(step, useReducedMotion());
    const [cloud, setCloud] = useState(false);

    const scenes: Record<SceneId, (live: boolean) => ReactNode> = {
        books: () => <SceneBooks />,
        roses: (live) => <SceneRoses live={live} />,
        desk: () => <SceneDesk />,
        tray: () => <SceneTray />,
        oranges: (live) => <SceneOranges live={live} />,
        opened: (live) => <SceneFilm film="opened" live={live} title={t("signup.look.title")} delay={1.5} className="sc-title-opened" />,
        bottle: (live) => <SceneBottle live={live} name={name} address={address} onCloud={setCloud} />,
        shop: (live) => <SceneFilm {...signupShopFilm(trade)} live={live} title={t("signup.film.lastStep")} delay={1} className="sc-title-shop" />,
        car: () => <SceneCar />,
        gold: () => <SceneGold />,
    };
    const layers: { layer: Layer; is: "off" | "on" | "next" }[] = [];
    if (off) layers.push({ layer: off, is: "off" });
    layers.push({ layer: on, is: "on" });
    if (next) layers.push({ layer: next, is: "next" });
    return (
        <section
            aria-label={name || t("signup.look.title")}
            data-testid="signup-cinema"
            data-scene={on.id}
            className={cn(balooArabic.variable, "relative isolate h-full overflow-hidden bg-[#0b0907] [container-type:size]")}
        >
            {layers.map(({ layer: { n, id }, is }) => (
                <div
                    key={n}
                    ref={is === "on" ? onRef : is === "next" ? nextRef : undefined}
                    className={`sc-scene sc-${is}`}
                    data-first={n === 0 || undefined}
                    data-waits={is === "next" || !started || undefined}
                >
                    {scenes[id](is !== "next" && started)}
                </div>
            ))}
            <Image src="/brand/fermi-wordmark.svg" alt="Fermi" width={92} height={28} unoptimized className="sc-mark absolute z-10 h-auto" data-cloud={cloud || undefined} data-waits={!started || undefined} />
        </section>
    );
}
