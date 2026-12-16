"use client";

import { CircleCheck, MessageCircleMore, RotateCw, ShoppingBag, Truck, type LucideIcon } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { hoursAndMinutes, type DaySaving } from "@/lib/merchant-guide/value";
import { cn } from "@/lib/utils";
import { TILES, type ExampleStatus } from "./example-data";

const STOPS: readonly { status: ExampleStatus; icon: LucideIcon }[] = [
    { status: "new", icon: ShoppingBag },
    { status: "confirmed", icon: MessageCircleMore },
    { status: "courier", icon: Truck },
    { status: "delivered", icon: CircleCheck },
];

function clock(minutes: number): string {
    const { hours, minutes: rest } = hoursAndMinutes(minutes);
    return `${hours}:${String(rest).padStart(2, "0")}`;
}

function Clock({ minutes, fast, className }: { minutes: number; fast: boolean; className: string }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className={cn("absolute left-5 top-4 flex items-center gap-2.5", className)}>
            <span className="relative h-12 w-12 rounded-full border-[3px] border-current">
                <span className={cn("absolute bottom-1/2 left-1/2 -ml-[1.5px] h-4 w-[3px] rounded bg-current", fast ? "fr-spin-fast" : "fr-spin-slow")} />
            </span>
            <span className="text-4xl font-extrabold leading-none tabular-nums" data-testid={fast ? "two-days-old" : "two-days-fermi"}>
                {clock(minutes)}
            </span>
            <span dir={dir} className="text-sm font-semibold opacity-75">{t("guide.intro.hour")}</span>
        </div>
    );
}

/**
 * The merchant's day today next to the same day on Fermi, as a moving
 * picture: messages, a notebook and retyping while the clock races, against
 * orders that walk through their steps by themselves. The two clocks are
 * the savings model's own numbers for their orders a day.
 */
export function TwoDays({ saving }: { saving: DaySaving }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className="pointer-events-none relative grid h-[400px] select-none grid-cols-2 overflow-hidden rounded-3xl" aria-hidden="true" data-testid="two-days">
            <div className="fr-lines relative overflow-hidden bg-[#e8e0d2] saturate-[0.6]">
                <span dir={dir} className="absolute right-4 top-4 rounded-full bg-black/10 px-3 py-1 text-sm font-extrabold text-neutral-800">{t("guide.intro.old")}</span>
                <Clock minutes={saving.oldMinutes} fast className="text-[#d0353a]" />
                <RotateCw className="fr-spin-back absolute right-10 top-20 h-14 w-14 text-[#d0353a]" />
                <div className="absolute left-6 top-24 h-[250px] w-[150px] -rotate-6 rounded-[22px] border-[6px] border-neutral-800 bg-white px-2 py-3 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.5)]">
                    {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                        <span
                            key={i}
                            className={cn("fr-pop my-1.5 block h-5 rounded-full", i % 3 === 1 ? "ml-auto w-[55%] bg-neutral-200" : "w-[70%] bg-[#d9f5c9]")}
                            style={{ ["--fr-i" as string]: i }}
                        />
                    ))}
                </div>
                <div className="absolute left-[165px] top-32 h-[200px] w-[170px] rotate-3 rounded-md border-l-[10px] border-[#c9a24a] bg-[#fffdf3] px-3.5 py-4 shadow-[0_14px_30px_-16px_rgba(0,0,0,0.5)]">
                    {[85, 60, 92, 70, 88, 52].map((w, i) => (
                        <span key={i} className="fr-write my-3 block h-[3px] rounded bg-[#2d3e8f]" style={{ ["--fr-w" as string]: `${w}%`, ["--fr-i" as string]: i }} />
                    ))}
                </div>
                <div className="absolute bottom-5 right-5 w-[190px] -rotate-2 rounded-2xl bg-white p-3 shadow-[0_14px_30px_-16px_rgba(0,0,0,0.5)]">
                    {[0, 1, 2].map((i) => (
                        <span key={i} className="fr-type relative my-1.5 block h-6 overflow-hidden rounded-lg border-[1.5px] border-[#cfc8ba]" style={{ ["--fr-i" as string]: i }} />
                    ))}
                </div>
            </div>

            <div className="relative overflow-hidden bg-[radial-gradient(120%_90%_at_80%_0%,#2a2d10_0%,#121212_55%)] text-white">
                <span dir={dir} className="absolute right-4 top-4 rounded-full bg-[var(--nav-accent)]/15 px-3 py-1 text-sm font-extrabold text-[var(--nav-accent)]">{t("guide.intro.fermi")}</span>
                <Clock minutes={saving.fermiMinutes} fast={false} className="text-[var(--nav-accent)]" />
                <div className="absolute inset-x-6 top-28 h-[230px]">
                    <span className="absolute left-[12.5%] right-[12.5%] top-6 h-0.5 bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.3)_0_6px,transparent_6px_12px)]" />
                    <div className="absolute inset-x-0 top-0 grid grid-cols-4">
                        {STOPS.map(({ status, icon: Icon }) => (
                            <span key={status} className="grid justify-items-center gap-2 text-xs text-neutral-300">
                                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#262626] text-[var(--nav-accent)]"><Icon className="h-6 w-6" /></span>
                                <span dir={dir}>{t(`ex.status.${status}`)}</span>
                            </span>
                        ))}
                    </div>
                    {[0, 1, 2].map((i) => (
                        <span key={i} className="fr-ride absolute left-0 flex w-1/4 justify-center" style={{ top: 96 + i * 44, ["--fr-i" as string]: i }}>
                            <span className="flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-xs font-bold tabular-nums text-black shadow-[0_10px_24px_-8px_rgba(238,255,0,0.5)]">
                                <span className={cn("h-5 w-5 rounded-md", TILES[i * 2])} />#{1042 + i}
                            </span>
                        </span>
                    ))}
                </div>
            </div>
            <span className="absolute left-1/2 top-1/2 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-sm font-black text-black shadow-[0_8px_24px_-8px_rgba(0,0,0,0.5)]">VS</span>
        </div>
    );
}
