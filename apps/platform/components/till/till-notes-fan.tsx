import type { CSSProperties } from "react";
import { formatIqdNumber } from "@scheniders/shared";
import { NOTE_TILES } from "./till-colors";
import "./till-notes-fan.css";

/** How far apart two notes stand while there is room, and the room there is, in pixels. */
const STEP = 66;
const ROOM = 380;
/** The lean of the first and the last note. */
const LEAN = 11;

/**
 * The change as the notes it is: they slide out of the drawer one by one and
 * stand there as a fan, in the order the hand takes them. The line above it
 * says the same in numbers, so the picture itself is not read out.
 */
export function TillNotesFan({ notes }: { notes: readonly { note: number; count: number }[] }) {
    const each = notes.flatMap(({ note, count }) => Array.from({ length: count }, () => note));
    const step = each.length > 1 ? Math.min(STEP, ROOM / (each.length - 1)) : 0;
    const middle = (each.length - 1) / 2;
    return (
        <div aria-hidden="true" className="relative h-32 w-[34rem] max-w-full [clip-path:inset(-4rem_0_0_0)]">
            {each.map((note, i) => {
                const side = middle === 0 ? 0 : (i - middle) / middle;
                return (
                    <div
                        key={i}
                        className="till-note absolute bottom-0 left-1/2 h-24 w-36 rounded-lg border border-black/10 text-sm font-bold tabular-nums text-[#1d1715] shadow-[0_1px_3px_rgb(0_0_0/0.12)]"
                        style={{
                            "--nth": i,
                            background: NOTE_TILES[note],
                            // The outer notes stand a little lower, as in a hand.
                            transform: `translate(calc(-50% + ${(i - middle) * step}px), ${side * side * 14 - 4}px) rotate(${side * LEAN}deg)`,
                        } as CSSProperties}
                    >
                        <span className="absolute left-2.5 top-1.5">{formatIqdNumber(note)}</span>
                        <span className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/45" />
                    </div>
                );
            })}
            <div className="absolute inset-x-0 bottom-0 h-6 rounded-t-xl bg-[#14532D] dark:bg-emerald-900" />
        </div>
    );
}
