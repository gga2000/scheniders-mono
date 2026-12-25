"use client";

// =====================================================================
// DeliveryRoad — a delivery time picked as a stop on the road
// =====================================================================
// One row per place, all on the same stops, so two rows compare at a
// glance: the truck stands at the chosen time and the road behind it takes
// that time's colour, the same one the map uses.
// =====================================================================

import { useId } from "react";
import { Truck, X } from "lucide-react";
import type { LocaleCode } from "@scheniders/shared";
import { deliveryTimeWords } from "@scheniders/shared/service-promises";
import { cn } from "@/lib/utils";
import { timeColour } from "./delivery-map";

export interface DeliveryRoadProps {
    label: string;
    value: number | null;
    stops: readonly number[];
    locale: LocaleCode;
    testId: string;
    onPick: (hours: number) => void;
    /** Present on a governorate that can go back to the shared time. */
    onRemove?: () => void;
    removeLabel?: string;
}

export function DeliveryRoad({ label, value, stops, locale, testId, onPick, onRemove, removeLabel }: DeliveryRoadProps): React.ReactElement {
    const id = useId();
    const at = value === null ? -1 : stops.indexOf(value);
    const colour = value === null ? null : timeColour(value);
    const half = 50 / stops.length;
    return (
        <div data-testid={testId} className="flex items-start gap-2">
            <span id={id} className="w-24 shrink-0 pt-1 text-left! text-sm font-semibold text-foreground">{label}</span>
            <div role="group" aria-labelledby={id} className="relative grid min-w-0 flex-1 auto-cols-fr grid-flow-col">
                <span aria-hidden="true" className="absolute top-3 h-1.5 rounded-full bg-foreground/10" style={{ left: `${half}%`, right: `${half}%` }}>
                    <span
                        className="block h-full w-full origin-left rounded-full"
                        style={{ transform: `scaleX(${Math.max(0, at) / Math.max(1, stops.length - 1)})`, backgroundColor: colour?.fill, transition: "transform var(--motion-slow) var(--motion-ease-out)" }}
                    />
                </span>
                {stops.map((h, i) => (
                    <button
                        key={h}
                        type="button"
                        aria-pressed={i === at}
                        data-testid={`${testId}-${h}`}
                        onClick={() => onPick(h)}
                        className="group relative flex min-h-12 flex-col items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                        <span aria-hidden="true" className="grid h-7 place-items-center">
                            <span className={cn("size-2.5 rounded-full border-2 border-(--card-bg)", i < at ? "bg-[color-mix(in_srgb,var(--foreground)_65%,var(--card-bg))]" : "bg-[color-mix(in_srgb,var(--foreground)_35%,var(--card-bg))] group-hover:bg-foreground")} />
                        </span>
                        <span className={cn("whitespace-nowrap text-xs leading-5", i === at ? "font-bold text-foreground" : "text-muted-foreground group-hover:text-foreground")}>
                            {deliveryTimeWords(h, locale)}
                        </span>
                    </button>
                ))}
                {colour && at >= 0 && (
                    <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-0 top-0 grid h-7 place-items-center"
                        style={{ width: `${100 / stops.length}%`, transform: `translateX(${at * 100}%)`, transition: "transform var(--motion-slow) var(--motion-ease-out)" }}
                    >
                        <span className="grid size-7 place-items-center rounded-full shadow-sm ring-2 ring-(--card-bg)" style={{ backgroundColor: colour.fill, color: colour.ink }}>
                            <Truck className="size-4" />
                        </span>
                    </span>
                )}
            </div>
            <span className="w-8 shrink-0">
                {onRemove && (
                    <button type="button" aria-label={removeLabel} onClick={onRemove} className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground">
                        <X className="size-4" />
                    </button>
                )}
            </span>
        </div>
    );
}
