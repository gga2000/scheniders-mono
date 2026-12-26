"use client";

import { Moon, Target } from "lucide-react";
import { HILL_TONES, HillChart, type HillTone } from "@scheniders/ui/hill-chart";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useElementSize } from "@scheniders/ui/use-element-size";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { useTextDir } from "@/hooks/use-language";
import { inPoints, type GoalFace, type GoalQuestion } from "@/lib/goals/goal-face";
import { cn, formatCount } from "@/lib/utils";
import { GoalRing } from "./goal-ring";
import { NUMBER_FACE } from "./number-face";

const TONE: Record<GoalFace["look"], HillTone> = { day: "red", month: "dusk", rest: "night" };
/** `row` stands in a page's own row. `small` stands over the page, or in a slim bar. In px. */
const SIZES = {
    row: { height: 56, ring: 44, gap: 12, points: 7, title: "text-[19px]", moon: "right-3.5 top-2 size-5" },
    small: { height: 46, ring: 35, gap: 10, points: 5, title: "text-[16px]", moon: "right-3 top-1.5 size-4" },
} as const;
/** Flat ground between the words and the foot of the hill, or the round end where there is no hill. */
const PLAIN = 14;
/** The least a hill needs to look like one. */
const HILL = 80;

interface GoalPillProps {
    face: GoalFace | GoalQuestion;
    size: keyof typeof SIZES;
    /** The room there is for it, in px. Where its words do not fit, the ring stands alone. */
    width: number;
    /** The whole goal is open. */
    open: boolean;
    onPress: (pill: HTMLButtonElement) => void;
    className?: string;
}

/** The goal as a pill: how far in the ring, what is left in words, and the day as a hill behind them. A press opens all of it. */
export function GoalPill({ face, size, width, open, onPress, className }: GoalPillProps) {
    const dir = useTextDir();
    const [words, { width: wordsWidth }] = useElementSize<HTMLSpanElement>();
    const { height, ring, gap, points, title, moon } = SIZES[size];
    const asks = face.look === "ask";
    const sky = asks ? "#e8cfa6" : HILL_TONES[TONE[face.look]].sky;
    const edge = (height - ring) / 2;
    const wordsEnd = edge + ring + gap + wordsWidth + PLAIN;
    const alone = wordsEnd > width;
    return (
        <button
            type="button"
            onClick={(e) => onPress(e.currentTarget)}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={face.said}
            title={face.said}
            data-testid="goal-pill"
            data-look={face.look}
            // In the page's own row Bimo may stand on it (components/helper/page/read-page.ts).
            data-bimo-ledge={size === "row" || undefined}
            className={cn(
                "flex items-center overflow-hidden rounded-full text-left transition-[filter] duration-200 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d91f36]",
                asks ? "text-[#1d1715]" : "text-white", balooArabic.variable, balooDigits.variable, className ?? "relative",
            )}
            style={{ width: alone ? height : width, height, background: sky, paddingLeft: edge, gap }}
        >
            {!asks && wordsWidth > 0 && wordsEnd + HILL <= width && <PillHill face={face} points={points} from={wordsEnd} />}
            {/* Clear sky around the ring: the ground begins beside it. */}
            {!asks && <span className="absolute inset-y-0 left-0 aspect-square rounded-full" style={{ background: sky }} />}
            {asks ? (
                <span className="grid shrink-0 place-items-center rounded-full bg-[#1d1715] text-[#ffd29a]" style={{ width: ring, height: ring }}>
                    <Target className="size-1/2" aria-hidden="true" />
                </span>
            ) : (
                <GoalRing value={face.value} goal={face.goal} size={ring} colour={face.reached ? HILL_TONES.red.mark : "#ffffff"} track="#ffffff40">
                    <Figure figure={face.figure} small={size === "small"} />
                </GoalRing>
            )}
            {/* Lifted off the ground the hill stands on. Without room they stay, unseen: their size says when there is room again. */}
            <span ref={words} dir={dir} className={cn("grid shrink-0 whitespace-nowrap", alone ? "invisible absolute" : "relative", !asks && (size === "row" ? "-mt-2" : "-mt-1.5"))}>
                <b className={cn("font-bold", title, "leading-[1.2]", NUMBER_FACE)}>{face.title}</b>
                {size === "row" && <span className="text-[12px] font-semibold leading-tight opacity-95">{face.line}</span>}
            </span>
            {face.look === "rest" && !alone && (
                <Moon className={cn("absolute", moon)} style={{ color: HILL_TONES.night.mark }} fill="currentColor" strokeWidth={0} aria-hidden="true" />
            )}
        </button>
    );
}

function PillHill({ face, points, from }: { face: GoalFace; points: number; from: number }) {
    // Nothing before the first hour: the ground runs flat under the words and climbs from there.
    const hill = [0, ...inPoints(face.hill, points)].map((value) => ({ value, label: "" }));
    return (
        <HillChart
            tone={TONE[face.look]} points={hill} label="" strip={{ from }}
            // The one gold thing on it: where the day stands now, or the moon over a quiet shop.
            highlight={face.look === "rest" ? undefined : hill.length - 1}
            className="pointer-events-none absolute inset-0"
        />
    );
}

function Figure({ figure: { value, percent }, small }: { figure: GoalFace["figure"]; small: boolean }) {
    const long = String(value).length + (percent ? 1 : 0);
    const size = long > 3 ? "text-[11px]" : long === 3 ? (small ? "text-[12px]" : "text-[14px]") : small ? "text-[16px]" : "text-[20px]";
    return <RollingNumber value={value} format={percent ? (n) => `${formatCount(n)}%` : formatCount} className={cn("font-bold leading-none", size, NUMBER_FACE)} />;
}
