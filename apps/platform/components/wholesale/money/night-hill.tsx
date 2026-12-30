"use client";

import { useElementSize } from "@scheniders/ui/use-element-size";
import { useLanguage } from "@/hooks/use-language";
import { CLIMB, clock, type Layer, type Night } from "@/lib/wholesale/night";
import { formatCount } from "@/lib/utils";

export const LAYER_COLOR: Record<Layer, string> = { shops: "#ffd29a", till: "#7fae93", online: "#f5efe4" };
/** The widest layer is painted first and the shops last, over it. */
const PAINTED: readonly Layer[] = ["online", "till", "shops"];
const FOOT = 38;
const HEAD = 22;
const STEPS = 400;
/** The dot of now stands a little before the edge. */
const NOW_AT = 0.94;

/** The evening as one hill of three layers: a shop's payment is a step up, with its name on it. */
export function NightHill({ night, label }: { night: Night; label: string }) {
    const { t } = useLanguage();
    const [box, { width, height }] = useElementSize<HTMLDivElement>();
    const base = height - FOOT;
    const most = Math.max(1, night.top("online", night.to));
    const minuteAt = (x: number) => night.from + Math.min(1, x / NOW_AT) * (night.to - night.from);
    const xOf = (minute: number) => ((minute - night.from) / (night.to - night.from)) * NOW_AT * width;
    const yOf = (money: number) => base - (money / most) * (base - HEAD);
    const wide = width > 700;
    const hours = night.hours.filter((_, i) => wide || i % 2 === 0);
    const hourWords = (hour: number, first: boolean) => {
        const { time, morning } = clock(hour * 60);
        return first && morning ? t("wholesale.money.morning", { time }) : time;
    };
    return (
        <div ref={box} dir="ltr" role="img" aria-label={label} className="relative min-h-[180px] flex-1">
            {width > 0 && (
                <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true" className="absolute inset-0 text-[13px] font-semibold">
                    {PAINTED.map((layer) => (
                        <path
                            key={layer} fill={LAYER_COLOR[layer]}
                            d={`M${Array.from({ length: STEPS + 1 }, (_, i) => `${((i / STEPS) * width).toFixed(1)} ${yOf(night.top(layer, minuteAt(i / STEPS))).toFixed(1)}`).join("L")}V${base}H0Z`}
                        />
                    ))}
                    <rect x="0" y={base} width={width} height={FOOT} fill="#1d1715" />
                    {hours.map((hour, i) => <text key={hour} x={xOf(hour * 60)} y={height - 13} textAnchor="middle" fill="#ffffff" fillOpacity="0.8">{hourWords(hour, i === 0)}</text>)}
                    <text x={NOW_AT * width} y={height - 13} textAnchor="middle" fill="#ffffff">{t("wholesale.money.now")}</text>
                    {night.pays.map((pay) => {
                        // Its words stand in its own step, when the step is tall enough and there is room before the edge.
                        const x = xOf(pay.minute) + 8;
                        const y = yOf(pay.over);
                        if (y > base - 26 || yOf(pay.under) - y < 24 || x > width - 210) return null;
                        return <text key={pay.id} x={x + CLIMB * 8} y={y + 21} fill="#1d1715" fontWeight="700">{wide ? `\u2068${pay.shop} ${formatCount(pay.amount)}\u2069` : formatCount(pay.amount)}</text>;
                    })}
                    <circle cx={NOW_AT * width} cy={yOf(night.top("online", night.to))} r="10" fill="#ffffff" stroke="#1d1715" strokeWidth="3" />
                </svg>
            )}
        </div>
    );
}
