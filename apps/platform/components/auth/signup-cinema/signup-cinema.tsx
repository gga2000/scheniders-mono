"use client";

import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { balooArabic } from "@/app/fonts/baloo";
import { useReducedMotion } from "@/components/first-run/film";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { Foot } from "./foot";
import { REEL, type SceneId } from "./reel";
import { SceneBar } from "./scene-bar";
import { SceneCamp } from "./scene-camp";
import { SceneCar } from "./scene-car";
import { SceneCat } from "./scene-cat";
import { SceneDawn } from "./scene-dawn";
import { SceneDress } from "./scene-dress";
import { SceneLipstick } from "./scene-lipstick";
import { ScenePhones } from "./scene-phones";
import { ScenePlant } from "./scene-plant";
import { SceneRide } from "./scene-ride";
import { SceneShave } from "./scene-shave";
import { SceneTools } from "./scene-tools";
import { useReel } from "./use-reel";
import "./signup-cinema.css";

const SCENES: Record<SceneId, (live: boolean) => ReactNode> = {
    camp: (live) => <SceneCamp live={live} />,
    shave: (live) => <SceneShave live={live} />,
    bar: (live) => <SceneBar live={live} />,
    lipstick: (live) => <SceneLipstick live={live} />,
    ride: (live) => <SceneRide live={live} />,
    phones: () => <ScenePhones />,
    dawn: (live) => <SceneDawn live={live} />,
    tools: () => <SceneTools />,
    car: () => <SceneCar />,
    dress: (live) => <SceneDress live={live} />,
    cat: (live) => <SceneCat live={live} />,
    plant: (live) => <ScenePlant live={live} />,
};

interface SignupCinemaProps {
    name: string;
    /** `noon.usefermi.com`, or null until there is a name to make one from. */
    address: string | null;
}

/**
 * Beside the sign-up questions on a wide screen: twelve of Fermi's ready
 * shops, picked one by one, each filling the whole side and doing the one
 * thing it is loved for. The name they type is on every shop from that moment.
 *
 * Each scene is the template's own photos and letters moved by the page, not a
 * recording, so it is sharp and whole in a window of any shape.
 */
export function SignupCinema({ name, address }: SignupCinemaProps) {
    const { t } = useLanguage();
    const { at, lifting, waiting, started, onRef, nextRef } = useReel(useReducedMotion());
    const on = REEL[at] ?? REEL[0];
    return (
        <section
            aria-label={name || t("signup.look.title")}
            data-testid="signup-cinema"
            data-scene={on.id}
            className={cn(balooArabic.variable, "relative isolate h-full overflow-hidden bg-[#0b0907] [container-type:size]")}
        >
            {REEL.map(({ id, ink, shade }, i) => {
                const is = i === at ? "on" : i === at - 1 && lifting ? "off" : i === at + 1 && waiting ? "next" : null;
                if (!is) return null;
                return (
                    <div
                        key={id}
                        ref={is === "on" ? onRef : is === "next" ? nextRef : undefined}
                        className={`sc-scene sc-${is}`}
                        data-first={i === 0 || undefined}
                        data-waits={is === "next" || !started || undefined}
                        style={{ "--ink": ink, "--shade": shade ?? "transparent" } as CSSProperties}
                    >
                        {SCENES[id](is !== "next" && started)}
                        <Foot name={name} address={address} />
                    </div>
                );
            })}
            <Image src="/brand/fermi-wordmark.svg" alt="Fermi" width={92} height={28} unoptimized className="sc-mark absolute z-10 h-auto" data-ink={on.mark} data-waits={!started || undefined} />
        </section>
    );
}
