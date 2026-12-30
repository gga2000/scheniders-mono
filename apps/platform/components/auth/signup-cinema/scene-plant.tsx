"use client";

import { useEffect, useRef, useState } from "react";
import type { PlantScene, Scene } from "@scheniders/sections/looks/t6/sandana/watering";
import { plantWords } from "@/app/fonts/signup-words";
import { useReducedMotion } from "@/components/first-run/film";
import { cn } from "@/lib/utils";
import { Art } from "./art";
import "./scene-plant.css";

/** Where things stand on the photo, in shares of it, and where the plant rests in its film, in seconds (look t6_sandana). */
const WALL: Omit<Scene, "word"> = {
    clip: "grow",
    rests: [0, 1.8, 3.25, 4.5],
    pot: { x: 0.5, half: 0.17, soil: 0.735 },
    ledge: 0.905,
    stands: [0.905, 0.828],
    pours: [
        [0.769, 0.431],
        [0.769, 0.42],
        [0.789, 0.251],
    ],
};
/** On the wall before the first watering, and after each. */
const SAYS = ["اسقيها", "بعد", "بعد", "فتحت!"] as const;
const FIRST_MS = 700;

/** A plant shop: three waterings and it flowers. The last scene, so its flowers stay. */
export function ScenePlant({ live }: { live: boolean }) {
    const still = useReducedMotion();
    const [plant, setPlant] = useState<PlantScene | null>(null);
    const [painted, setPainted] = useState(false);
    const [drunk, setDrunk] = useState(0);
    const stage = useRef<HTMLDivElement>(null);
    const wall = useRef<HTMLCanvasElement>(null);
    const rain = useRef<HTMLCanvasElement>(null);
    const words = useRef<HTMLParagraphElement>(null);
    const clip = useRef<HTMLVideoElement>(null);
    const carrier = useRef<HTMLDivElement>(null);
    const can = useRef<HTMLDivElement>(null);
    const rose = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        const poster = stage.current?.querySelector<HTMLImageElement>("img");
        const parts = { stage: stage.current, wall: wall.current, rain: rain.current, clip: clip.current, carrier: carrier.current, can: can.current, rose: rose.current, words: words.current };
        if (still || !poster || !parts.stage || !parts.wall || !parts.rain || !parts.clip || !parts.carrier || !parts.can || !parts.rose || !parts.words) return;
        const { stage: photo, wall: plaster, rain: water, clip: film, carrier: hand, can: tin, rose: spout, words: line } = parts;
        // The paint goes where the written word stands: under Fermi's name in a window of any width.
        const word = { x: line.offsetLeft / photo.clientWidth, y: line.offsetTop / photo.clientHeight, w: line.offsetWidth / photo.clientWidth, h: line.offsetHeight / photo.clientHeight };
        let made: PlantScene | null = null;
        let gone = false;
        const watering = import("@scheniders/sections/looks/t6/sandana/watering").then(({ plantScene }) => {
            if (gone) return;
            made = plantScene({ stage: photo, wall: plaster, rain: water, clip: film, carrier: hand, can: tin, rose: spout, poster }, { ...WALL, word }, 0, setPainted);
            void made.say(SAYS[0], false);
            setPlant(made);
        });
        // Where it cannot be had, the pot and its word stay as they stand.
        watering.catch(() => undefined);
        return () => {
            gone = true;
            made?.free();
        };
    }, [still]);

    useEffect(() => {
        if (!live || !plant) return;
        let gone = false;
        const timer = window.setTimeout(async () => {
            for (const [i] of WALL.pours.entries()) {
                const next = i + 1;
                const grew = await plant.water(next, () => {
                    setDrunk(next);
                    if (SAYS[next] !== SAYS[i]) void plant.say(SAYS[next] ?? "", true);
                });
                if (gone || !grew) return;
            }
        }, FIRST_MS);
        return () => {
            gone = true;
            window.clearTimeout(timer);
        };
    }, [live, plant]);

    return (
        <div className={cn(plantWords.className, "sc-plant absolute inset-0")}>
            <div ref={stage} className="sc-tall sc-plant-wall">
                <Art file={still ? "plant-flowers.webp" : "plant-pot.webp"} className="inset-0 h-full w-full" />
                <video ref={clip} src="/onboarding/signup/plant-grow.mp4" muted playsInline preload="auto" disablePictureInPicture tabIndex={-1} aria-hidden="true" className={cn("absolute inset-0 h-full w-full object-cover", drunk === 0 && "opacity-0")} />
                <canvas ref={wall} aria-hidden="true" className={cn("absolute inset-0 h-full w-full", !painted && "opacity-0")} />
                <p ref={words} dir="rtl" aria-hidden="true" className={cn("sc-plant-word absolute whitespace-nowrap text-center", painted && "opacity-0")}>
                    {SAYS[still ? 3 : drunk]}
                </p>
                <canvas ref={rain} aria-hidden="true" className="absolute inset-0 h-full w-full" />
                <div ref={carrier} aria-hidden="true" className={cn("sc-plant-carrier absolute", still && "hidden")}>
                    <div ref={can} className="sc-plant-can relative">
                        <Art file="plant-can.webp" className="static block w-full" />
                        <span ref={rose} className="absolute left-[5%] top-[81%]" />
                    </div>
                </div>
            </div>
        </div>
    );
}
