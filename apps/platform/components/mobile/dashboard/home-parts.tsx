"use client";

import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { INK_EDGE, PHONE_DISPLAY, PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { HILL_TONES } from "@scheniders/ui/hill-chart";

// The parts of the phone's Home that its loading page has too (home-outline.tsx),
// so what is read first stays where it is when the page takes over.

/** One line of waiting work, around a WorkLine. */
export const NEED_LINE = "flex min-h-[64px] items-center gap-3 rounded-[20px] px-1 active:bg-white/10";

/** What needs the merchant, as one picture: the red field carries the number, the ink block under it the work. */
export function NeedsField({ waiting, children }: { waiting: ReactNode; children: ReactNode }) {
    const { t } = useLanguage();
    return (
        <section aria-labelledby="phone-home-needs" className={cn(INK_EDGE, "overflow-hidden rounded-[32px] text-white")} style={{ background: PHONE_LOOK.red }}>
            <div className="flex items-end justify-between gap-3 px-6 pb-4 pt-5">
                <div className="min-w-0">
                    <h2 id="phone-home-needs" className={cn(PHONE_DISPLAY, "text-[22px] font-bold leading-tight")}>{t("phone.home.needsYou")}</h2>
                    <p className="mt-0.5 text-[15px] font-medium text-white/80">{t("phone.home.waiting")}</p>
                </div>
                <p className="flex text-[84px] font-extrabold leading-[0.82] tracking-tight tabular-nums" data-testid="phone-home-waiting">{waiting}</p>
            </div>
            <ul className="rounded-t-[28px] p-2" style={{ background: PHONE_LOOK.ink }}>{children}</ul>
        </section>
    );
}

export function AllClear() {
    const { t } = useLanguage();
    return (
        <section className={cn(INK_EDGE, "flex items-center gap-4 rounded-[32px] p-6 text-white")} style={{ background: PHONE_LOOK.ink }}>
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full" style={{ background: PHONE_LOOK.gold, color: PHONE_LOOK.ink }}>
                <Check className="h-7 w-7" strokeWidth={2.6} />
            </span>
            <div>
                <h2 className={cn(PHONE_DISPLAY, "text-[22px] font-bold leading-tight")}>{t("phone.home.allClear")}</h2>
                <p className="mt-0.5 text-[15px] text-white/70">{t("phone.home.allClearBody")}</p>
            </div>
        </section>
    );
}

const TILE = "flex min-h-[132px] flex-col justify-between rounded-[28px] bg-[var(--card-bg)] p-5";
const TILE_NAME = "text-[15px] font-medium text-[var(--foreground-muted)]";

interface TodayTilesProps {
    orders: ReactNode;
    /** «البارحة: 9»; nothing when yesterday had none. */
    yesterday: ReactNode;
    sales: ReactNode;
}

/** Today's two numbers. */
export function TodayTiles({ orders, yesterday, sales }: TodayTilesProps) {
    const { t } = useLanguage();
    return (
        <section aria-label={t("phone.home.today")} className="grid grid-cols-2 gap-3">
            <div className={TILE}>
                <p className={TILE_NAME}>{t("phone.home.ordersToday")}</p>
                <div>
                    <p className="flex text-[48px] font-extrabold leading-none tracking-tight text-foreground tabular-nums">{orders}</p>
                    <p className="mt-1.5 flex text-[13px] text-[var(--foreground-muted)] empty:hidden has-[>:empty]:hidden">{yesterday}</p>
                </div>
            </div>
            <div className={TILE}>
                <p className={TILE_NAME}>{t("phone.home.salesToday")}</p>
                <div>
                    <div className="flex h-12 items-center">{sales}</div>
                    <p className="mt-1.5 text-[13px] text-[var(--foreground-muted)]">{t("phone.home.salesFrom")}</p>
                </div>
            </div>
        </section>
    );
}

/** Orders of the last seven days on the night hill (packages/ui hill-chart), under their name. */
export function WeekField({ children }: { children?: ReactNode }) {
    const { t } = useLanguage();
    return (
        <section aria-labelledby="phone-home-week" className={cn(INK_EDGE, "flex h-[230px] flex-col overflow-hidden rounded-[32px] text-white")} style={{ background: HILL_TONES.night.sky }}>
            <h2 id="phone-home-week" className={cn(PHONE_DISPLAY, "px-6 pt-5 text-[20px] font-bold leading-tight")}>{t("phone.home.week")}</h2>
            {children}
        </section>
    );
}
