"use client";

// What happens to the parcel at each stage, about two seconds each: it lands,
// the customer says yes, it is taped, the van takes it, the door opens, the
// money comes. Each scene ends at rest, and that end is all that shows to anyone
// who asked their device for less motion (the app's MotionConfig, and Flourish).

import type { ReactNode } from "react";
import { motion, useReducedMotion, type Transition } from "framer-motion";
import { EASE_MOVE, EASE_OUT } from "@scheniders/ui/motion";
import type { OrderWalkStop } from "@/lib/merchant-guide/first-order";
import { BEYOND, GOLD, INK, line, OFF_SCREEN, SAND, SAND_DARK, spot, STAGE_COLOR, STOP, W, WHITE, type Spot } from "./parcel-stage";

/** Everything stands this far above the line, clear of its stops. */
const LIFT = 10;
/** The parcel and the van are drawn small, and shown this much bigger. */
const SIZE = 1.22;
const POP: [number, number, number, number] = [0.34, 1.56, 0.64, 1];
const FOOT = { originX: 0.5, originY: 1 } as const;
const xs = (spots: readonly Spot[]): number[] => spots.map((p) => p.x);
const ys = (spots: readonly Spot[]): number[] => spots.map((p) => p.y - LIFT);

/** Spots from one stop to the next in `hops` jumps along the line. */
function hopping(from: Spot, to: Spot, hops: number, height: number): Spot[] {
    const spots = line(from.x, to.x, hops * 8);
    return spots.map((p, i) => ({ x: p.x, y: p.y - height * Math.abs(Math.sin((i / 8) * Math.PI)) }));
}

export function ParcelScene({ stage }: { stage: OrderWalkStop }) {
    switch (stage) {
        case "new":
            return <Lands />;
        case "confirmed":
            return <Agreed />;
        case "packed":
            return <Taped />;
        case "in_transit":
            return <OnTheVan />;
        case "delivered":
            return <AtTheDoor />;
        case "completed":
            return <Paid />;
    }
}

/** It drops from the sky, bounces, springs open, and rings. */
function Lands() {
    const { x, y } = STOP.new;
    return (
        <g transform={`translate(${x} ${y - LIFT})`}>
            <Flourish>
                {[0, 1, 2].map((i) => (
                    <motion.circle
                        key={i}
                        cy={-14 * SIZE}
                        r={25}
                        fill="none"
                        stroke={WHITE}
                        strokeWidth={2.5}
                        initial={{ scale: 0.5, opacity: 0 }}
                        animate={{ scale: [0.5, 0.64, 2.3], opacity: [0, 0.75, 0] }}
                        transition={{ duration: 1.3, delay: 0.5 + i * 0.4, times: [0, 0.08, 1], ease: EASE_OUT }}
                    />
                ))}
                {[-1, 1].map((side) => (
                    <motion.ellipse
                        key={side}
                        rx={6}
                        ry={3}
                        fill={WHITE}
                        initial={{ x: side * 17, opacity: 0, scale: 0.4 }}
                        animate={{ x: side * 42, opacity: [0, 0.6, 0], scale: 1.3 }}
                        transition={{ duration: 0.5, delay: 0.36, ease: EASE_OUT }}
                    />
                ))}
            </Flourish>
            <motion.g
                initial={{ y: -240 }}
                animate={{ y: [-240, 0, -16, 0, -4, 0] }}
                transition={{ duration: 0.95, times: [0, 0.4, 0.6, 0.78, 0.89, 1], ease: ["easeIn", "easeOut", "easeIn", "easeOut", "easeIn"] }}
            >
                <Squash delay={0.38}>
                    <Flaps from={0} to={1} delay={0.62} />
                    <Body />
                </Squash>
            </motion.g>
        </g>
    );
}

/** Two hops to the next stop, and the customer's yes pops up over it. */
function Agreed() {
    const path = hopping(STOP.new, STOP.confirmed, 2, 16);
    return (
        <motion.g initial={{ x: path[0].x, y: path[0].y - LIFT }} animate={{ x: xs(path), y: ys(path) }} transition={{ duration: 0.62, ease: "linear" }}>
            <Squash delay={0.6}>
                <Flaps from={1} to={1} />
                <Body />
            </Squash>
            <g transform={`translate(3 ${-43 * SIZE})`}>
                <Flourish>
                    {[-62, -28, 6, 40, 74].map((turn, i) => (
                        <g key={turn} transform={`translate(1 -17) rotate(${turn})`}>
                            <motion.path
                                d="M0,-25 v-8"
                                stroke={WHITE}
                                strokeWidth={3}
                                strokeLinecap="round"
                                initial={{ y: 12, opacity: 0 }}
                                animate={{ y: [12, 0, -3], opacity: [0, 1, 0] }}
                                transition={{ duration: 0.55, delay: 0.95 + i * 0.03, ease: EASE_OUT }}
                            />
                        </g>
                    ))}
                </Flourish>
                <motion.g initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.42, delay: 0.62, ease: POP }} style={{ originX: 0.3, originY: 1 }}>
                    <path d="M-12,-32 H15 A9,9 0 0 1 24,-23 V-14 A9,9 0 0 1 15,-5 H-1 L-9,4 V-5 H-12 A9,9 0 0 1 -21,-14 V-23 A9,9 0 0 1 -12,-32Z" fill={WHITE} />
                    <motion.path
                        d="M-6,-19 l5.4,5.6 10.6,-11.4"
                        fill="none"
                        stroke={STAGE_COLOR.confirmed}
                        strokeWidth={4.4}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.3, delay: 0.86, ease: EASE_MOVE }}
                    />
                </motion.g>
            </g>
        </motion.g>
    );
}

/** The flaps fold, the tape runs down, and the label is stamped on. */
function Taped() {
    const path = hopping(STOP.confirmed, STOP.packed, 2, 14);
    return (
        <motion.g initial={{ x: path[0].x, y: path[0].y - LIFT }} animate={{ x: xs(path), y: ys(path) }} transition={{ duration: 0.55, ease: "linear" }}>
            <Flourish>
                {[-150, -118, -62, -30].map((turn, i) => (
                    <motion.rect
                        key={turn}
                        x={-2.5}
                        y={-2}
                        width={5}
                        height={4}
                        rx={1}
                        fill={i % 2 ? GOLD : WHITE}
                        initial={{ x: 0, y: -20, opacity: 0, rotate: 0 }}
                        animate={{ x: Math.cos((turn * Math.PI) / 180) * 46, y: -20 + Math.sin((turn * Math.PI) / 180) * 40, opacity: [0, 1, 0], rotate: turn }}
                        transition={{ duration: 0.6, delay: 1.24, ease: EASE_OUT }}
                    />
                ))}
            </Flourish>
            <Squash delay={1.2}>
                <Flaps from={1} to={0} delay={0.6} />
                <Body />
                <motion.rect x={-4} y={-26} width={8} height={26} fill="#E5243B" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.3, delay: 0.84, ease: EASE_MOVE }} style={{ originY: 0 }} />
                <motion.g initial={{ scale: 2.6, opacity: 0, rotate: -14 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ duration: 0.2, delay: 1.08, ease: "easeIn" }}>
                    <Label />
                </motion.g>
            </Squash>
        </motion.g>
    );
}

// The van comes in from the left, waits while the parcel jumps on, and drives to the next stop.
const VAN_IN = line(-OFF_SCREEN, STOP.packed.x - 4, 12);
/** Where the van waits: a little short of the door. */
const VAN_STOP = STOP.in_transit.x - 5;
const VAN_OUT = line(STOP.packed.x - 4, VAN_STOP, 8);
const VAN_WAIT = 6;
/** Seconds from one of its spots to the next. */
const VAN_PACE = 0.072;
const VAN_WAY = [...VAN_IN, ...Array.from({ length: VAN_WAIT }, () => VAN_IN[VAN_IN.length - 1]), ...VAN_OUT];
/** Where the parcel stands on the van's bed, and how small it is there. */
const BED = { x: -10 * SIZE, y: -11 * SIZE, scale: 0.8 } as const;
const VAN_DRIVE = (VAN_WAY.length - 1) * VAN_PACE;
const PARCEL_WAY = VAN_WAY.map((van, i): Spot => {
    const on = { x: van.x + BED.x, y: van.y + BED.y };
    const jump = Math.min(1, Math.max(0, (i - VAN_IN.length + 1) / VAN_WAIT));
    if (jump === 1) return on;
    return { x: STOP.packed.x + (on.x - STOP.packed.x) * jump, y: STOP.packed.y + (on.y - STOP.packed.y) * jump - 26 * Math.sin(jump * Math.PI) };
});

function OnTheVan() {
    const drive: Transition = { duration: VAN_DRIVE, ease: "linear" };
    return (
        <>
            <motion.g initial={{ x: PARCEL_WAY[0].x, y: PARCEL_WAY[0].y - LIFT }} animate={{ x: xs(PARCEL_WAY), y: ys(PARCEL_WAY) }} transition={drive}>
                <motion.g
                    initial={{ scale: 1 }}
                    animate={{ scale: [1, 1, BED.scale, BED.scale] }}
                    transition={{ duration: VAN_DRIVE, times: [0, (VAN_IN.length - 1) / (VAN_WAY.length - 1), (VAN_IN.length + VAN_WAIT - 1) / (VAN_WAY.length - 1), 1] }}
                    style={FOOT}
                >
                    <g transform={`scale(${SIZE})`}>
                        <Closed />
                    </g>
                </motion.g>
            </motion.g>
            <motion.g initial={{ x: VAN_WAY[0].x, y: VAN_WAY[0].y - LIFT }} animate={{ x: xs(VAN_WAY), y: ys(VAN_WAY) }} transition={drive}>
                <Flourish>
                    {[0, 1, 2].map((i) => (
                        <motion.circle
                            key={i}
                            cx={-40}
                            cy={-6}
                            r={4}
                            fill={WHITE}
                            initial={{ x: 0, y: 0, scale: 0.4, opacity: 0 }}
                            animate={{ x: -20, y: -9, scale: 1.4, opacity: [0, 0.6, 0] }}
                            transition={{ duration: 0.6, delay: (VAN_IN.length + VAN_WAIT) * VAN_PACE + i * 0.18, ease: EASE_OUT }}
                        />
                    ))}
                </Flourish>
                <Van turns={4} duration={VAN_DRIVE} />
            </motion.g>
        </>
    );
}

// The van stops short of the door, the parcel jumps off, and the van drives on.
const DROP = spot(STOP.delivered.x - 38);
const LEAVE = [...line(VAN_STOP, DROP.x, 4), DROP, DROP, DROP, ...line(DROP.x, W + OFF_SCREEN, 12)];
const LEAVE_PACE = 0.085;
const JUMP_FROM: Spot = { x: DROP.x + BED.x, y: DROP.y + BED.y };
const JUMP = Array.from({ length: 9 }, (_, i): Spot => {
    const k = i / 8;
    return { x: JUMP_FROM.x + (STOP.delivered.x - JUMP_FROM.x) * k, y: JUMP_FROM.y + (STOP.delivered.y - JUMP_FROM.y) * k - 44 * Math.sin(k * Math.PI) };
});

/** The parcel rides to the drop, then takes half a second to reach the door. */
const RIDE = LEAVE.slice(0, 5).map((p): Spot => ({ x: p.x + BED.x, y: p.y + BED.y }));
const RIDE_TIME = (RIDE.length - 1) * LEAVE_PACE;
const DOOR_TIME = RIDE_TIME + 0.5;
const TO_DOOR = [...RIDE, ...JUMP.slice(1)];
const TO_DOOR_TIMES = TO_DOOR.map((_, i) => (i < RIDE.length ? i * LEAVE_PACE : RIDE_TIME + ((i - RIDE.length + 1) / (JUMP.length - 1)) * 0.5) / DOOR_TIME);

/** Small enough at the door to see who takes it. */
const AT_DOOR = 0.62;

function AtTheDoor() {
    const { x, y } = STOP.delivered;
    return (
        <>
            <Door open={{ from: 0, to: 1, delay: 1.0 }}>
                <motion.g initial={{ y: 34 }} animate={{ y: 0 }} transition={{ duration: 0.45, delay: 1.12, ease: POP }}>
                    <Customer />
                </motion.g>
            </Door>
            <motion.path
                d="M0,5 C-3,-1 -10,-1 -10,-7 C-10,-13 -3,-14 0,-8 C3,-14 10,-13 10,-7 C10,-1 3,-1 0,5Z"
                fill={WHITE}
                initial={{ x, y: y - 74, scale: 0, opacity: 0 }}
                animate={{ x: [x, x - 5, x + 3, x], y: y - 84, scale: 1, opacity: 1 }}
                transition={{ duration: 0.8, delay: 1.45, ease: EASE_OUT, scale: { duration: 0.4, delay: 1.45, ease: POP } }}
            />
            <motion.g
                initial={{ x: RIDE[0].x, y: RIDE[0].y - LIFT }}
                animate={{ x: xs(TO_DOOR), y: ys(TO_DOOR) }}
                transition={{ duration: DOOR_TIME, times: TO_DOOR_TIMES, ease: "linear" }}
            >
                <motion.g initial={{ scale: BED.scale }} animate={{ scale: [BED.scale, BED.scale, AT_DOOR] }} transition={{ duration: DOOR_TIME, times: [0, RIDE_TIME / DOOR_TIME, 1] }} style={FOOT}>
                    <Squash delay={DOOR_TIME}>
                        <Closed />
                    </Squash>
                </motion.g>
            </motion.g>
            <motion.g initial={{ x: LEAVE[0].x, y: LEAVE[0].y - LIFT }} animate={{ x: xs(LEAVE), y: ys(LEAVE) }} transition={{ duration: (LEAVE.length - 1) * LEAVE_PACE, ease: "linear" }}>
                <Van turns={5} duration={(LEAVE.length - 1) * LEAVE_PACE} />
            </motion.g>
        </>
    );
}

const NOTES = [
    { x: -9, y: -4, turn: -16 },
    { x: 7, y: -7, turn: 12 },
    { x: -1, y: 0, turn: -3 },
] as const;
const PIECES = Array.from({ length: 44 }, (_, i) => {
    const angle = -Math.PI / 2 + ((i * 7.3) % 5.2) - 2.6;
    const far = 50 + ((i * 29) % 96);
    return { dx: Math.cos(angle) * far * 1.25, up: Math.sin(angle) * far - 18, turn: 160 + ((i * 97) % 380), late: (i % 5) * 0.03 };
});
const PIECE_COLORS = [STAGE_COLOR.new, STAGE_COLOR.confirmed, STAGE_COLOR.packed, STAGE_COLOR.in_transit, STAGE_COLOR.delivered, WHITE];

/** The parcel goes in, the door closes, and the notes fly over to the last stop. */
function Paid() {
    const door = STOP.delivered;
    const end = STOP.completed;
    return (
        <>
            <Door open={{ from: 1, to: 0, delay: 0.42 }}>
                <motion.g initial={{ y: 0 }} animate={{ y: 36 }} transition={{ duration: 0.3, delay: 0.36, ease: "easeIn" }}>
                    <Customer />
                </motion.g>
                <motion.g initial={{ scale: AT_DOOR, y: -LIFT, opacity: 1 }} animate={{ scale: 0.45, y: -16, opacity: [1, 1, 0] }} transition={{ duration: 0.4, ease: EASE_MOVE }} style={FOOT}>
                    <g transform={`scale(${SIZE})`}>
                        <Closed />
                    </g>
                </motion.g>
            </Door>
            <Flourish>
                {PIECES.map((piece, i) => (
                    <motion.rect
                        key={i}
                        x={-2.5}
                        y={-4}
                        width={5}
                        height={i % 3 ? 8 : 5}
                        rx={i % 3 ? 1 : 2.5}
                        fill={PIECE_COLORS[i % PIECE_COLORS.length]}
                        initial={{ x: end.x, y: end.y - 34, opacity: 0, rotate: 0 }}
                        animate={{ x: [end.x, end.x + piece.dx * 0.8, end.x + piece.dx], y: [end.y - 34, end.y - 34 + piece.up, end.y + 26], opacity: [0, 1, 1, 0], rotate: piece.turn }}
                        transition={{ duration: 1.5, delay: 1.02 + piece.late, ease: ["easeOut", "easeIn"], opacity: { duration: 1.5, delay: 1.02 + piece.late, times: [0, 0.05, 0.75, 1] } }}
                    />
                ))}
            </Flourish>
            {NOTES.map((note, i) => (
                <motion.g
                    key={i}
                    initial={{ x: door.x, y: door.y - 36, scale: 0.3, rotate: 0, opacity: 0 }}
                    animate={{ x: [door.x, (door.x + end.x) / 2, end.x - 7 + note.x], y: [door.y - 36, door.y - 96, end.y - 30 + note.y], scale: [0.3, 0.8, 1.05], rotate: [0, 140 + i * 40, 360 + note.turn], opacity: 1 }}
                    transition={{ duration: 0.6, delay: 0.55 + i * 0.14, ease: ["easeOut", "easeIn"], opacity: { duration: 0.1, delay: 0.55 + i * 0.14 } }}
                >
                    <rect x={-19} y={-11.5} width={38} height={23} rx={3.5} fill={i === 2 ? STAGE_COLOR.confirmed : "#1f6a2c"} stroke={WHITE} strokeWidth={1.6} />
                    <circle r={5.6} fill="none" stroke={WHITE} strokeWidth={2.2} />
                    <path d="M-13,0 h2 M11,0 h2" stroke={WHITE} strokeWidth={2.2} strokeLinecap="round" />
                </motion.g>
            ))}
        </>
    );
}

/** The customer's door on the far side of the picture, with what stands in it. */
export function Door({ open, children }: { open?: { from: number; to: number; delay: number }; children?: ReactNode }) {
    const { x, y } = STOP.delivered;
    const swing = (amount: number): number => 1 - amount * 0.8;
    return (
        <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(1.14)`}>
            <path d="M-20,0 V-44 A20,20 0 0 1 20,-44 V0Z" fill={INK} />
            <clipPath id="parcel-doorway">
                <path d="M-14,0 V-44 A14,14 0 0 1 14,-44 V0Z" />
            </clipPath>
            <path d="M-14,0 V-44 A14,14 0 0 1 14,-44 V0Z" fill={GOLD} />
            <g clipPath="url(#parcel-doorway)">{open && children}</g>
            <motion.g initial={{ scaleX: swing(open?.from ?? 0) }} animate={{ scaleX: swing(open?.to ?? 0) }} transition={{ duration: 0.42, delay: open?.delay ?? 0, ease: EASE_MOVE }} style={{ originX: 0 }}>
                <path d="M-14,0 V-44 A14,14 0 0 1 14,-44 V0Z" fill={WHITE} />
                <circle cx={8.5} cy={-27} r={2} fill={INK} />
            </motion.g>
        </g>
    );
}

/** Head and shoulders, seen over the parcel, and pleased with it. */
function Customer() {
    return (
        <g transform="translate(1.5 0)">
            <path d="M-13,0 V-24 Q-13,-33 -4,-33 H4 Q13,-33 13,-24 V0Z" fill={STAGE_COLOR.packed} />
            <circle cy={-42} r={8.2} fill="#d59a6c" />
            <path d="M-8.4,-42.5 A8.4,8.4 0 0 1 8.4,-42.5 Q5,-46.5 0,-46.5 Q-5,-46.5 -8.4,-42.5Z" fill={INK} />
            <circle cx={-3} cy={-42} r={1} fill={INK} />
            <circle cx={3} cy={-42} r={1} fill={INK} />
            <path d="M-3,-39 Q0,-36 3,-39" fill="none" stroke={INK} strokeWidth={1.3} strokeLinecap="round" />
        </g>
    );
}

/** Rings, puffs and paper: only movement, so nothing of it is left for a device set to less motion. */
function Flourish({ children }: { children: ReactNode }) {
    return useReducedMotion() ? null : children;
}

/** A thud, seen in the box: flat and wide, then tall, then itself. */
function Squash({ delay, children }: { delay: number; children: ReactNode }) {
    return (
        <motion.g initial={{ scaleX: 1, scaleY: 1 }} animate={{ scaleX: [1, 1.16, 0.95, 1], scaleY: [1, 0.78, 1.07, 1] }} transition={{ duration: 0.36, delay, ease: EASE_OUT }} style={FOOT}>
            <g transform={`scale(${SIZE})`}>{children}</g>
        </motion.g>
    );
}

/** The box's two lids, 0 shut to 1 open. */
function Flaps({ from, to, delay = 0 }: { from: number; to: number; delay?: number }) {
    return (
        <>
            {["M-17,-25 L-26,-34 L-12,-37 L-1,-25Z", "M17,-25 L26,-34 L12,-37 L1,-25Z"].map((d) => (
                <motion.path key={d} d={d} fill={SAND_DARK} initial={{ scaleY: from }} animate={{ scaleY: to }} transition={{ duration: 0.26, delay, ease: to > from ? POP : EASE_MOVE }} style={{ originY: 1 }} />
            ))}
        </>
    );
}

function Body() {
    return (
        <>
            <rect x={-17} y={-26} width={34} height={26} rx={3} fill={SAND} />
            <rect x={-17} y={-26} width={34} height={4.5} rx={2} fill={SAND_DARK} />
        </>
    );
}

function Label() {
    return (
        <>
            <rect x={5.5} y={-12} width={9} height={8} rx={1} fill={WHITE} />
            <path d="M7.5,-9.4 h5 M7.5,-6.8 h3" stroke={INK} strokeWidth={1.1} />
        </>
    );
}

/** Shut, taped and labelled. */
function Closed() {
    return (
        <>
            <Body />
            <rect x={-4} y={-26} width={8} height={26} fill="#E5243B" />
            <Label />
        </>
    );
}

function Van({ turns, duration }: { turns: number; duration: number }) {
    return (
        <g transform={`translate(0 2) scale(${SIZE})`}>
            <rect x={-31} y={-13} width={44} height={5} rx={2} fill={WHITE} />
            <path d="M11,-8 V-31 Q11,-34 14,-34 H21 Q24,-34 25.4,-31 L30,-21 Q31,-19 31,-17 V-10 Q31,-8 29,-8 Z" fill={WHITE} />
            <path d="M16,-21 V-29.5 H21.5 L25.4,-21 Z" fill={INK} />
            <rect x={28} y={-16} width={3} height={4} rx={1} fill={GOLD} />
            {[-19, 19].map((x) => (
                <g key={x} transform={`translate(${x} -7)`}>
                    <motion.g initial={{ rotate: 0 }} animate={{ rotate: 360 * turns }} transition={{ duration, ease: "linear" }}>
                        <circle r={6} fill={INK} stroke={WHITE} strokeWidth={2.4} />
                        <path d="M-3,0 h6 M0,-3 v6" stroke={WHITE} strokeWidth={1.4} />
                    </motion.g>
                </g>
            ))}
        </g>
    );
}

/** `start` is how far along its way each one already is. */
const CLOUDS = [
    { y: 58, size: 1, start: 0.4 },
    { y: 86, size: 0.7, start: 0.52 },
    { y: 22, size: 0.6, start: 0.47 },
    { y: 40, size: 0.85, start: 0.69 },
    { y: 72, size: 0.8, start: 0.27 },
] as const;

/** They drift by for as long as the parcel is on its way. */
export function Clouds() {
    return (
        <Flourish>
            {CLOUDS.map(({ y, size, start }) => (
                <motion.g key={y} initial={{ x: W + BEYOND }} animate={{ x: -BEYOND }} transition={{ duration: 60 / size, delay: (-60 / size) * start, ease: "linear", repeat: Infinity }}>
                    <path transform={`translate(0 ${y}) scale(${size})`} d="M-24,10 A9,9 0 0 1 -20,-7 A13,13 0 0 1 4,-11 A10,10 0 0 1 21,-4 A7.5,7.5 0 0 1 22,10Z" fill={WHITE} fillOpacity={0.3} />
                </motion.g>
            ))}
        </Flourish>
    );
}
