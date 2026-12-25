import type { CSSProperties } from "react";
import "./paper-strips.css";

const COLOURS = ["#ffd29a", "#ffffff", "#d91f36", "#e8cfa6", "#ffd29a", "#6a2a35"] as const;
const COUNT = 26;

/** The same throw every time. The two steps never line up, so the strips fill the air instead of forming a line. */
const STRIPS = Array.from({ length: COUNT }, (_, i) => {
    const spread = ((i * 0.754878) % 1) * 2 - 1;
    const height = (i * 0.56984) % 1;
    return {
        colour: COLOURS[i % COLOURS.length],
        width: 7 + (i % 3) * 2,
        length: 14 + (i % 4) * 4,
        delay: 0.25 + height * 0.25,
        /** Seconds for one flip, each strip at its own pace. */
        flip: 0.7 + ((i * 0.381966) % 1) * 0.6,
        way: {
            "--strip-x": `${Math.round(spread * 260)}px`,
            "--strip-up": `${Math.round(-60 - height * 130)}px`,
            "--strip-down": `${Math.round(230 + height * 160)}px`,
            "--strip-turn": `${Math.round(spread * 540)}deg`,
        } as CSSProperties,
    };
});

/**
 * Thrown once over a win. Nothing to read, nothing to press, gone in three
 * seconds. `wide` throws them across a whole band instead of over a card, and
 * `after` waits that many seconds for what they celebrate.
 */
export function PaperStrips({ wide = false, after = 0 }: { wide?: boolean; after?: number }) {
    return (
        <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-6 z-10"
            style={{ "--strip-spread": wide ? 2.6 : 1 } as CSSProperties}
        >
            {STRIPS.map(({ colour, width, length, delay, flip, way }, i) => (
                <span key={i} className="paper-strip" style={{ ...way, animationDelay: `${after + delay}s` }}>
                    <i style={{ width, height: length, background: colour, animationDuration: `${flip}s` }} />
                </span>
            ))}
        </div>
    );
}
