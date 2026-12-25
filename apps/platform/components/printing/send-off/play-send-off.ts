import { springEasing } from "@scheniders/ui/motion";
import { IN_VAN } from "./van-scene";

const HOP_MS = 440;
const HOP_EVERY_MS = 165;
const FIRST_HOP_MS = 420;
const SHUTTER_MS = 300;
const DRIVE_MS = 1300;
const CROSSING_MS = 6500;

/** Where the boxes wait on the road behind the van, the last to be loaded first. */
const ON_ROAD = [[-104, -34], [-156, -34], [-208, -34], [-104, -68], [-156, -68], [-208, -68]] as const;

interface Cues {
    /** A box is in: how many of them now. */
    onBox: (loaded: number) => void;
    onAway: () => void;
}

/**
 * Plays the send-off over a drawn VanScene: the boxes hop into the van, which
 * gives under each one, the shutter comes down, the van pulls away, and a
 * little later it is seen crossing the bridge. Every movement ends in the
 * scene as drawn, so stopping it at any moment leaves the finished picture.
 */
export function playSendOff(scene: SVGSVGElement, cues: Cues): () => void {
    const part = (name: string) => [...scene.querySelectorAll<SVGElement>(`[data-part="${name}"]`)];
    const running: Animation[] = [];
    const timers: number[] = [];
    const move = (element: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
        running.push(element.animate(frames, { fill: "backwards", ...options }));
    };
    const at = (ms: number, act: () => void) => timers.push(window.setTimeout(act, ms));

    const [van] = part("van");
    const [tilt] = part("tilt");
    const [shell] = part("shell");
    const [shutter] = part("shutter");
    const [far] = part("far");
    const [farVan] = part("far-van");
    const boxes = part("box");
    const across = part("box-across");
    const up = part("box-up");
    const count = boxes.length;

    boxes.forEach((_, i) => {
        const [fromX, fromY] = ON_ROAD[count - 1 - i];
        const [toX, toY] = IN_VAN[i];
        const delay = FIRST_HOP_MS + i * HOP_EVERY_MS;
        const dx = fromX - toX;
        const dy = fromY - toY;
        move(across[i], [{ transform: `translateX(${dx}px)` }, { transform: "translateX(0)" }], { duration: HOP_MS, delay, easing: "cubic-bezier(.4,.1,.6,.95)" });
        move(up[i], [
            { transform: `translateY(${dy}px)`, easing: "cubic-bezier(.15,.7,.4,1)" },
            { transform: `translateY(${-76 - i * 4}px) rotate(5deg)`, offset: 0.46, easing: "cubic-bezier(.6,0,.85,.4)" },
            { transform: "translateY(0)" },
        ], { duration: HOP_MS, delay });
        // The van sits lower with every box, and what is already inside goes with it.
        const landed = delay + HOP_MS;
        for (const element of [shell, ...boxes.slice(0, i + 1)]) {
            move(element, [{ transform: "translateY(0)" }, { transform: "translateY(3.5px)", offset: 0.22 }, { transform: "translateY(-1.2px)", offset: 0.58 }, { transform: "translateY(0)" }], {
                duration: 340, delay: landed - 20, fill: "none", composite: "add", easing: "ease-out",
            });
        }
        at(landed, () => cues.onBox(i + 1));
    });

    const loaded = FIRST_HOP_MS + (count - 1) * HOP_EVERY_MS + HOP_MS;
    const shut = loaded + 120;
    move(shutter, [{ transform: "translateY(-82px)" }, { transform: "translateY(0)" }], { duration: SHUTTER_MS, delay: shut, easing: "cubic-bezier(.5,0,.75,.6)" });
    move(tilt, [{ transform: "translateY(0)" }, { transform: "translateY(2.5px)", offset: 0.3 }, { transform: "translateY(0)" }], { duration: 260, delay: shut + SHUTTER_MS - 10, composite: "add" });

    // It leans back, pulls away and picks up speed; the wheels turn exactly as far as the road passes.
    const away = shut + SHUTTER_MS + 260;
    const road = 520;
    const lean = -7;
    const drive = { duration: DRIVE_MS, delay: away } as const;
    const path = [
        { easing: "cubic-bezier(.4,0,.6,1)", x: 0 },
        { easing: "cubic-bezier(.55,.02,.75,.5)", x: lean, offset: 0.16 },
        { x: road },
    ];
    move(van, path.map(({ x, ...frame }) => ({ ...frame, transform: `translateX(${x}px)` })), drive);
    for (const wheel of part("wheel")) {
        move(wheel, path.map(({ x, ...frame }) => ({ ...frame, transform: `rotate(${(x / (2 * Math.PI * 20)) * 360}deg)` })), drive);
    }
    tilt.style.transformOrigin = "62px -20px";
    move(tilt, [
        { transform: "rotate(0deg)", easing: "ease-in-out" },
        { transform: "rotate(.7deg)", offset: 0.16, easing: "cubic-bezier(.3,0,.3,1)" },
        { transform: "rotate(-2.1deg)", offset: 0.42, easing: "ease-in-out" },
        { transform: "rotate(-.8deg)" },
    ], drive);
    move(van, [{ opacity: 1 }, { opacity: 1 }], { duration: away + DRIVE_MS });
    part("puff").forEach((puff, i) =>
        move(puff, [{ opacity: 0, transform: "none" }, { opacity: 1, offset: 0.2 }, { opacity: 0, transform: `translate(${-34 - i * 16}px,${-10 - i * 7}px) scale(${2.1 - i * 0.3})` }], {
            duration: 760, delay: away + 190 + i * 70, easing: "ease-out",
        }),
    );
    move(far, [{ transform: "translateX(16px)" }, { transform: "translateX(0)" }], { duration: DRIVE_MS + 500, delay: away + 180, easing: "cubic-bezier(.45,0,.2,1)" });
    part("light").forEach((light) => move(light, [{ fill: "#FFF6D8" }, { fill: "#FFC93C", offset: 0.15 }, { fill: "#FFC93C" }], { duration: DRIVE_MS + 260, delay: away - 260 }));

    move(scene, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 360, easing: springEasing() });
    at(away + DRIVE_MS * 0.62, cues.onAway);

    const crossing = away + DRIVE_MS + 350;
    move(farVan, [{ transform: "translateX(-124px)", opacity: 0 }, { opacity: 1, offset: 0.06 }, { transform: "translateX(0)", opacity: 1 }], {
        duration: CROSSING_MS, delay: crossing, easing: "cubic-bezier(.3,.3,.4,1)",
    });

    return () => {
        timers.forEach((timer) => window.clearTimeout(timer));
        running.forEach((animation) => animation.cancel());
    };
}
