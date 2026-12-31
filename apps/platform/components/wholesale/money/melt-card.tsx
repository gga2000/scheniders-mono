"use client";

import { useState } from "react";
import { DollarSign } from "lucide-react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleMelt } from "@/hooks/use-wholesale";
import { shortDay } from "@/lib/wholesale/days";
import { hasMelted, meltedAt, roughly, wallOf, type Melted } from "@/lib/wholesale/melt";
import type { Melt } from "@/lib/wholesale/schemas";
import type { T } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../amount";
import { CARD, DISPLAY, FILL_BUTTON } from "../look";
import { LoadState, Waiting } from "../load-state";
import { ShopName } from "../shop-name";
import { Slider } from "../slider";
import { useWholesaleWindow } from "../window-context";

/** What the dollar took from the money that is out with the shops, and who to collect from first. */
export function MeltCard() {
    const read = useWholesaleMelt();
    return (
        <LoadState read={read} waiting={<Waiting heights={[360]} />}>
            {(melt) => (!melt.debts.length ? null : hasMelted(melt) ? <Wall melt={melt} /> : <NotYet melt={melt} />)}
        </LoadState>
    );
}

/** Before the dollar moved there is nothing to count; it asks him to write it when it does. */
function NotYet({ melt }: { melt: Melt }) {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    return (
        <section className={cn(CARD, "flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4")}>
            <div className="min-w-0 flex-1 basis-80">
                <h2 className={cn("text-[21px] font-bold text-foreground", DISPLAY)}>{t("wholesale.melt.title")}</h2>
                <p className="mt-0.5 text-[15px] font-medium leading-relaxed text-muted-foreground">{t(melt.rate === null ? "wholesale.melt.noDollar" : "wholesale.melt.notMoved")}</p>
            </div>
            {mayWrite && <button type="button" onClick={() => open({ kind: "rate" })} className={FILL_BUTTON}><DollarSign className="size-[18px]" aria-hidden="true" />{t("wholesale.rate.title")}</button>}
        </section>
    );
}

const FIRST = 4;
const STEP = 5;

const unitsText = (t: T, units: number, unit: Melted["unit"]): string => (unit === "hundreds" ? t("wholesale.melt.dollars", { amount: formatCount(Math.round(units) * 100) }) : t("wholesale.n.cartons", { count: roughly(units) }));

function Wall({ melt }: { melt: Melt & { rate: number } }) {
    const { t } = useLanguage();
    const [dollar, setDollar] = useState(melt.rate);
    const rates = melt.debts.flatMap((debt) => debt.rate ?? []);
    const [least, most] = [Math.min(...rates, melt.rate), Math.ceil((melt.rate * 1.15) / STEP) * STEP];
    const now = meltedAt(melt, dollar);
    const wall = wallOf(now);
    const gone = now.bought - now.buys;
    const older = melt.rates_since !== null && melt.debts.some((debt) => debt.day < (melt.rates_since ?? ""));
    return (
        <section className="grid gap-x-10 gap-y-6 rounded-[24px] bg-[#1d1715] px-7 py-6 text-white max-md:px-5 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-5">
                <div className="flex flex-wrap gap-x-12 gap-y-3">
                    <div>
                        <h2 className="text-base font-bold">{t("wholesale.melt.out")}</h2>
                        <p className={cn("text-[clamp(38px,4vw,56px)] font-bold leading-[1.1]", DISPLAY)}><Amount value={now.owed} /></p>
                    </div>
                    <div>
                        <h2 className="text-base font-bold">{t(now.unit === "cartons" ? "wholesale.melt.buys" : "wholesale.melt.worth")}</h2>
                        <p role="status" className={cn("text-[clamp(38px,4vw,56px)] font-bold leading-[1.1] text-[#ffd29a] [unicode-bidi:plaintext]", DISPLAY)}>{unitsText(t, now.buys, now.unit)}</p>
                    </div>
                </div>
                <div aria-hidden="true" className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${wall.across}, minmax(0, 1fr))` }}>
                    {Array.from({ length: wall.blocks }, (_, i) => (
                        <i key={i} className={cn("relative block aspect-[1.12] rounded-[15%] transition-[background-color,transform] duration-300 motion-reduce:duration-0", i < wall.standing ? "bg-[#d8a76e]" : "scale-[.86] bg-[#352c27]")}>
                            {i < wall.standing && <b className="absolute left-[40%] top-0 h-[34%] w-1/5 bg-[#d91f36]" />}
                        </i>
                    ))}
                </div>
                <p className={cn("text-[22px] font-bold leading-snug [unicode-bidi:plaintext]", DISPLAY)}>{Math.round(now.lost) > 0 ? t("wholesale.melt.gone", { what: unitsText(t, gone, now.unit), amount: formatCount(Math.round(now.lost / 1000) * 1000) }) : t("wholesale.melt.nothing")}</p>
            </div>
            <div className="flex min-w-0 flex-col gap-5">
                <label className="grid gap-4">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-4 text-base font-bold">
                        <span>{t(dollar === melt.rate ? "wholesale.melt.today" : "wholesale.melt.if")}</span>
                        <span className={cn("text-[26px] leading-none", DISPLAY)}><Amount value={dollar * 100} /></span>
                    </span>
                    <Slider min={least} max={most} step={STEP} value={dollar} onChange={(e) => setDollar(Number(e.target.value))} aria-label={t("wholesale.melt.if")} className="mb-2 bg-white/15 dark:bg-white/15" />
                </label>
                {now.shops.length > 0 && (
                    <section className="rounded-[18px] bg-white/[0.08] px-4 pb-1.5 pt-3">
                        <h3 className={cn("text-[19px] font-bold", DISPLAY)}>{t("wholesale.melt.first")}</h3>
                        <ul className="mt-1 divide-y divide-white/15">
                            {now.shops.slice(0, FIRST).map((shop) => (
                                <li key={shop.id}>
                                    <QuietLink href={`/wholesale/shops/${shop.id}`} className="flex min-h-[58px] items-center gap-4 py-2 hover:underline hover:underline-offset-4">
                                        <span className="min-w-0 flex-1">
                                            <ShopName name={shop.shop} className="text-white" />
                                            <span className="block text-sm font-medium text-white/75 [unicode-bidi:plaintext]">{t("wholesale.melt.since", { days: t("wholesale.n.days", { count: shop.days }), amount: formatCount(shop.owed) })}</span>
                                        </span>
                                        <span className={cn("text-xl font-bold text-[#ffd29a]", DISPLAY)}><Amount value={-Math.round(shop.lost / 1000) * 1000} sign /></span>
                                    </QuietLink>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
                {older && melt.rates_since && <p className="text-sm font-medium leading-relaxed text-white/75">{t("wholesale.melt.older", { day: shortDay(melt.rates_since) })}</p>}
            </div>
        </section>
    );
}
