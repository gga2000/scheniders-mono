import { EASE_MOVE, EASE_OUT, MOTION } from "@scheniders/ui/motion";

const bezier = (curve: readonly number[]) => `cubic-bezier(${curve.join(", ")})`;
const MOVE = bezier(EASE_MOVE);

/**
 * How the nth label lies on the pile, and the shade of its paper, so each one
 * stands out from the one under it. They repeat: a new one covers the one four
 * before it to the edge.
 */
const POSES = [
    { x: "-0.8%", turn: -4, paper: "#ffffff" },
    { x: "0.6%", turn: 3, paper: "#f6efe3" },
    { x: "-0.2%", turn: -1.5, paper: "#ffffff" },
    { x: "1%", turn: 1.8, paper: "#f6efe3" },
] as const;
export const POSE_COUNT = POSES.length;
/** From just under the slot down onto the pile, in the label's own height. */
const FALL = 0.42;
/** Under the slot, all of it out. */
const OUT = "translateY(6%)";

/** Where the nth label rests: the paper hangs under the slot, the label in it has come off and lies on the pile. */
export function restOf(nth: number): { paper: string; label: string; shade: string } {
    const { x, turn, paper } = POSES[nth % POSE_COUNT];
    return { paper: OUT, label: `translate(${x}, ${FALL * 100}%) rotate(${turn}deg)`, shade: paper };
}

/**
 * One label comes out of the slot in the short pushes of a real printer, comes
 * off at one corner first and drops onto the pile. `held`: it stops halfway and
 * creeps on until `release` is called.
 */
export function feedLabel(
    paper: HTMLElement,
    label: HTMLElement,
    { nth, pace, held, onOff, onDown }: { nth: number; pace: number; held: boolean; onOff: () => void; onDown: () => void },
): { release: () => void; stop: () => void } {
    const rest = restOf(nth);
    const running = new Set<Animation>();
    const play = (element: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions, then?: () => void) => {
        const animation = element.animate(frames, options);
        running.add(animation);
        animation.onfinish = () => {
            running.delete(animation);
            then?.();
        };
        return animation;
    };

    const drop = () => {
        onOff();
        play(
            label,
            [
                { transform: "none", easing: "ease-out" },
                { transform: "translateY(2.4%) rotate(-3deg)", offset: 0.22, easing: "cubic-bezier(.45, 0, .7, .6)" },
                { transform: rest.label.replace(`${FALL * 100}%`, `${FALL * 100 + 1.2}%`), offset: 0.72, easing: "ease-out" },
                { transform: rest.label },
            ],
            { duration: Math.min(MOTION.slow * 1000, 160 + pace * 0.5) },
            onDown,
        );
    };

    // The label's own rest is down on the pile: until it drops it is held up in the paper.
    const hold = label.animate({ transform: ["none", "none"] }, { duration: 1, fill: "both" });
    running.add(hold);
    const off = () => {
        hold.cancel();
        running.delete(hold);
        drop();
    };

    let creeping: Animation | null = null;
    if (held) {
        creeping = play(paper, [{ transform: "translateY(-102%)", easing: MOVE }, { transform: "translateY(-52%)", offset: 0.05, easing: bezier(EASE_OUT) }, { transform: "translateY(-18%)" }], { duration: 16_000, fill: "forwards" });
    } else {
        play(
            paper,
            [
                { transform: "translateY(-102%)", easing: "linear" },
                { transform: "translateY(-76%)", offset: 0.24, easing: "linear" },
                { transform: "translateY(-73%)", offset: 0.34, easing: MOVE },
                { transform: "translateY(-37%)", offset: 0.62, easing: "linear" },
                { transform: "translateY(-33%)", offset: 0.7, easing: MOVE },
                { transform: OUT },
            ],
            { duration: Math.min(MOTION.spread * 1000, pace * 0.85) },
            off,
        );
    }

    return {
        release: () => {
            if (!creeping) return;
            const from = getComputedStyle(paper).transform;
            creeping.cancel();
            running.delete(creeping);
            creeping = null;
            play(paper, [{ transform: from }, { transform: OUT }], { duration: MOTION.base * 1000, easing: MOVE }, off);
        },
        stop: () => running.forEach((animation) => animation.cancel()),
    };
}
