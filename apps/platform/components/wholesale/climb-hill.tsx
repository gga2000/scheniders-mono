"use client";

import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { hillPaths } from "@scheniders/ui/hill-layout";
import { useBend } from "@scheniders/ui/use-bend";
import { useElementSize } from "@scheniders/ui/use-element-size";
import { useLanguage } from "@/hooks/use-language";
import { cn, formatCount } from "@/lib/utils";
import { DISPLAY } from "./look";

const { hill: HILL, line: LINE, mark: GOLD } = HILL_TONES.red;
/** Room beside the first and the last dot, under the hill and over the goal. */
const START = 26, SIDES = 78, GROUND = 34, SKY = 58;
/** A number needs this much of the hill under its dot, and this much room beside it; with less it stands in millions, or not at all. */
const DEEP = 46, WIDE = 90, NARROW = 38;

export interface ClimbStep {
    key: string;
    amount: number;
    /** Already in his hand: this part of the climb is gold. The paid steps come first. */
    paid: boolean;
}

/** Every shop is a step up one hill, to the dotted line of the money he needs. */
export function ClimbHill({ steps, goal, label, className }: { steps: readonly ClimbStep[]; goal: number; label: string; className?: string }) {
    const { t } = useLanguage();
    const [box, { width, height }] = useElementSize<HTMLDivElement>();
    const sum = steps.reduce((all, step) => all + step.amount, 0);
    const top = Math.max(1, goal, sum);
    const base = height - GROUND;
    const yOf = (money: number) => base - (money / top) * (height - GROUND - SKY);
    const apart = (width - SIDES) / Math.max(1, steps.length);
    const spots = steps.reduce<{ x: number; y: number; money: number }[]>((all, step, i) => {
        const money = all[i].money + step.amount;
        return [...all, { x: START + (i + 1) * apart, y: yOf(money), money }];
    }, [{ x: START, y: base, money: 0 }]);
    const { spots: now, bending } = useBend(spots, `${width}x${height}`, label);
    const { hill, line } = hillPaths(now, width, height);
    const paid = steps.findLastIndex((step) => step.paid) + 1;
    const goalAt = yOf(goal);
    const whole = apart > WIDE;
    return (
        <div ref={box} dir="ltr" role="img" aria-label={label} className={cn("relative min-h-[230px]", className)}>
            {width > 0 && (
                <svg width={width} height={height} aria-hidden="true" className={cn("absolute inset-0 overflow-hidden rounded-[inherit]", DISPLAY)}>
                    <path d={hill} fill={HILL} />
                    <path d={`M0 ${goalAt}H${width}`} stroke={GOLD} strokeWidth="2.5" strokeDasharray="2 8" strokeLinecap="round" />
                    <path d={line} fill="none" stroke={LINE} strokeWidth="5" />
                    {paid > 0 && !bending && <path d={hillPaths(spots.slice(0, paid + 1), width, height, true).line} fill="none" stroke={GOLD} strokeWidth="8" />}
                    {!bending && steps.map((step, i) => {
                        const { x, y } = spots[i + 1];
                        const own = i < paid;
                        return (
                            <g key={step.key}>
                                <circle cx={x} cy={y} r={own ? 10 : 8} fill={own ? GOLD : LINE} stroke={HILL} strokeWidth="3" />
                                {height - y > DEEP && apart > NARROW && <text x={x - 14} y={y + 34} fontSize="17" fontWeight="700" fill={own ? GOLD : LINE}>{whole ? formatCount(step.amount) : Number((step.amount / 1_000_000).toFixed(2))}</text>}
                            </g>
                        );
                    })}
                    {!whole && apart > NARROW && <text x={width - 16} y="24" textAnchor="end" fontSize="14" fontWeight="600" fill={LINE}>{t("wholesale.owed.inMillions")}</text>}
                    <text x="18" y={Math.max(24, goalAt - 12)} fontSize="17" fontWeight="700" fill={GOLD}>{t("wholesale.need.goal")}</text>
                </svg>
            )}
        </div>
    );
}

