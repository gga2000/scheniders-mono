"use client";

import { cn } from "@scheniders/shared";
import type { PlanStep } from "@scheniders/shared/wholesale";
import { useElementSize } from "./use-element-size";

const INK = { hill: "#1d1715", line: "#ffffff", gold: "#ffd29a" } as const;
/** Room for the days under the stairs, and over the first one. */
const GROUND = 40, SKY = 46;
/** A day and its month fit in this. */
const DAY_WIDTH = 46;

/**
 * A debt that comes down a step every week: black stairs with a white edge down
 * to the ground, the paid ones gold, a dot where it stands now. Paint what is
 * around it with one flat dark colour, such as the hill's red (HILL_TONES.red.sky).
 * `beside`: from the md width up it stands beside words, so the white edge also climbs its first side.
 */
export function StairsChart({ steps, label, dayName, beside = false, className }: { steps: readonly PlanStep[]; label: string; dayName: (day: string) => string; beside?: boolean; className?: string }) {
  const [box, { width, height }] = useElementSize<HTMLDivElement>();
  return (
    <div ref={box} role="img" aria-label={label} className={cn("relative min-h-[200px] w-full", className)}>
      {width > 0 && steps.length > 0 && <Stairs steps={steps} dayName={dayName} beside={beside} width={width} height={height} />}
    </div>
  );
}

function Stairs({ steps, dayName, beside, width, height }: { steps: readonly PlanStep[]; dayName: (day: string) => string; beside: boolean; width: number; height: number }) {
  const total = steps.reduce((sum, step) => sum + step.amount, 0);
  const floor = height - GROUND;
  const wide = width / (steps.length + 0.6);
  // Where the debt stands before each step, and at the end.
  const tops = steps.reduce<number[]>((all, step) => [...all, all[all.length - 1] - step.amount], [total]).map((left) => floor - (left / total) * (floor - SKY));
  const edge = steps.reduce((path, _, i) => `${path}H${wide * (i + 1)}V${tops[i + 1]}`, `M0 ${tops[0]}`) + `H${width}`;
  const now = steps.findIndex((step) => step.paid < step.amount);
  const at = now < 0 ? { x: width - wide * 0.3, y: floor } : { x: wide * (now + 0.5), y: tops[now] };
  const every = Math.ceil(DAY_WIDTH / wide);
  return (
    <svg width={width} height={height} aria-hidden="true" className="absolute inset-0 overflow-hidden rounded-[inherit]">
      <path d={`${edge}V${height}H0Z`} fill={INK.hill} />
      {steps.map((step, i) => step.paid > 0 && <rect key={step.day} x={wide * i} y={tops[i]} width={(wide * step.paid) / step.amount + 0.5} height={height - tops[i]} fill={INK.gold} />)}
      <path d={edge} fill="none" stroke={INK.line} strokeWidth={5} strokeLinejoin="round" />
      {beside && <path d={`M2.5 ${height}V${tops[0] - 2.5}`} stroke={INK.line} strokeWidth={5} className="max-md:hidden" />}
      {steps.map((step, i) => i % every === 0 && (
        <text key={step.day} x={wide * (i + 0.5)} y={height - 14} textAnchor="middle" fontSize={15} fontWeight={700} fill={step.paid >= step.amount ? INK.hill : step.late ? "#ff8a90" : INK.line}>{dayName(step.day)}</text>
      ))}
      <circle cx={at.x} cy={at.y} r={11} fill={INK.gold} stroke={INK.hill} strokeWidth={4} />
    </svg>
  );
}
