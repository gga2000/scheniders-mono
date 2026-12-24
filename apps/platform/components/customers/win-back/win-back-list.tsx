"use client";

import { Check, Package } from "lucide-react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import type { WinBackDay, WinBackPerson } from "@/hooks/use-win-back";
import { cn } from "@/lib/utils";
import { arabicMonths, monthsSince } from "@/lib/win-back-message";
import { CARD, DISPLAY } from "./win-back-look";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** «قبل 4 أشهر»; the English text writes the number itself. */
export function agoWords(key: "winBack.ago" | "winBack.lastOrder", iso: string, t: Translate): string {
    const count = monthsSince(iso);
    return t(key, { count, time: arabicMonths(count) });
}

export function ordersWords(count: number, t: Translate): string {
    if (count === 1) return t("winBack.orders.one");
    if (count === 2) return t("winBack.orders.two");
    return t(count <= 10 ? "winBack.orders.few" : "winBack.orders.many", { count });
}

export function LastProductPicture({ person, size, className }: { person: WinBackPerson; size: number; className: string }) {
    const url = person.product?.image_url;
    return url
        ? <ThumbImg src={url} size={size} alt="" className={cn("shrink-0 object-cover", className)} />
        : <span className={cn("grid shrink-0 place-items-center bg-foreground/[0.07] text-muted", className)}><Package className="h-1/2 w-1/2" aria-hidden="true" /></span>;
}

/** Today's people. A tick means the chat was opened; two orders or more shows in gold. */
export function WinBackList({ day, current, onPick }: { day: WinBackDay; current: string | null; onPick: (phone: string) => void }) {
    const { t } = useLanguage();
    // A shop with fewer quiet customers than the goal finishes with what it has.
    const goal = Math.min(day.goal, day.opened + day.people.filter((p) => !p.opened_at).length);
    return (
        <section aria-label={t("winBack.list")} className={cn(CARD, "flex max-h-[420px] min-h-0 flex-col overflow-hidden lg:max-h-none")}>
            <header className="px-5 pb-3 pt-4">
                <div className="flex items-center justify-between gap-3">
                    <h2 className="font-bold text-foreground">{t("winBack.list")}</h2>
                    <span data-win-back-count className={cn("text-[22px] font-bold leading-none tabular-nums text-foreground", DISPLAY)}>{day.opened} / {goal}</span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-foreground/10">
                    <div className="h-full rounded-full bg-[#d91f36]" style={{ width: `${Math.min(100, (day.opened / Math.max(goal, 1)) * 100)}%` }} />
                </div>
            </header>
            <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
                {day.people.map((person) => {
                    const on = person.phone === current;
                    const what = person.product?.name ?? person.item_name;
                    return (
                        <li key={person.phone}>
                            <button
                                type="button"
                                data-win-back-person={person.phone}
                                aria-current={on ? "true" : undefined}
                                onClick={() => onPick(person.phone)}
                                className={cn(
                                    "flex min-h-[60px] w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left",
                                    on ? "bg-[#1d1715] text-white dark:bg-white/15" : "text-foreground hover:bg-foreground/[0.04]",
                                    person.opened_at && !on && "opacity-60",
                                )}
                            >
                                <LastProductPicture person={person} size={44} className="h-11 w-11 rounded-xl" />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[15px] font-bold leading-6">{person.name || t("winBack.noName")}</span>
                                    <span className={cn("block truncate text-[13px] leading-5", on ? "text-white/75" : "text-muted")}>
                                        {what && <><bdi>{what}</bdi> · </>}{agoWords("winBack.ago", person.bought_at, t)}
                                    </span>
                                </span>
                                {person.opened_at
                                    ? <Check className="h-5 w-5 shrink-0" aria-label={t("winBack.opened")} />
                                    : person.orders > 1 && <span className="shrink-0 rounded-full bg-[#ffd29a] px-2.5 py-0.5 text-xs font-bold text-[#1d1715]">{ordersWords(person.orders, t)}</span>}
                            </button>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
