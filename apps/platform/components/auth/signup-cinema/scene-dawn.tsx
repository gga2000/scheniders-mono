"use client";

import { Art } from "./art";
import { useBeats } from "./use-beats";
import { Words } from "./words";
import "./scene-dawn.css";

/** When the evening comes, in ms. */
const EVENING_MS = [2500] as const;
const X = "100% - var(--u) * 48";

/** A skin care shop: the morning's routine, then the evening's (look t3_dawn). */
export function SceneDawn({ live }: { live: boolean }) {
    const evening = useBeats(live, EVENING_MS) > 0;
    return (
        <div className="sc-dawn absolute inset-0" data-evening={evening || undefined}>
            <div className="sc-tall sc-dawn-table">
                <Art file="dawn-morning.webp" className="inset-0 h-full w-full" />
                <Art file="dawn-evening.webp" className="sc-dawn-late inset-0 h-full w-full" />
            </div>
            <div className="sc-dawn-early absolute inset-0">
                <Words file="dawn-morning" x={X} y={170} />
            </div>
            <div className="sc-dawn-late absolute inset-0">
                <Words file="dawn-evening" x={X} y={170} />
            </div>
            <div className="sc-dawn-switch absolute">
                <span className="sc-dawn-knob absolute" />
                <Art file="dawn-key-evening.svg" className="sc-dawn-key left-0" />
                <Art file="dawn-key-morning.svg" className="sc-dawn-key right-0" />
            </div>
        </div>
    );
}
