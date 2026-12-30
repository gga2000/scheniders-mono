"use client";

import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage } from "@/hooks/use-language";
import { nightOf, type Layer } from "@/lib/wholesale/night";
import type { Money } from "@/lib/wholesale/schemas";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../amount";
import { DISPLAY } from "../look";
import { LAYER_COLOR, NightHill } from "./night-hill";

export function NightCard({ money }: { money: Money }) {
    const { t } = useLanguage();
    const night = nightOf(money);
    const out = money.debts.reduce((sum, d) => sum + d.owed, 0);
    const legend: [Layer, string][] = [["online", t("wholesale.money.online")], ["till", t("wholesale.money.till")], ["shops", t("nav.groupWholesale")]];
    return (
        <section className="flex min-h-80 flex-col overflow-hidden rounded-[24px] bg-[linear-gradient(to_top,#1d1715_28px,#16372c_0)] text-white">
            <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-4 px-7 pt-6 max-md:px-5 max-md:pt-5">
                <div>
                    <h2 className="text-base font-bold">{t("wholesale.money.tonight")}</h2>
                    <p className={cn("text-[clamp(46px,5.4vw,70px)] font-bold leading-[1.05]", DISPLAY)}><RollingNumber value={night.all} format={formatCount} /></p>
                </div>
                <div className="xl:ml-auto xl:pt-2">
                    <h2 className="text-[15px] font-semibold text-white/80">{t("wholesale.money.stillOut")}</h2>
                    <p className={cn("text-[34px] font-bold leading-tight", DISPLAY)}><RollingNumber value={out} format={formatCount} /></p>
                </div>
                <dl className="grid min-w-44 gap-1.5 text-[15px] font-semibold max-md:w-full">
                    {legend.map(([layer, name]) => (
                        <div key={layer} className="flex items-center gap-2.5">
                            <dt className="flex flex-1 items-center gap-2.5"><i className="size-3.5 shrink-0 rounded-[5px]" style={{ background: LAYER_COLOR[layer] }} />{name}</dt>
                            <dd className={cn("text-[17px] font-bold", DISPLAY)}><Amount value={night.totals[layer]} /></dd>
                        </div>
                    ))}
                </dl>
            </div>
            <NightHill night={night} label={t("wholesale.money.tonight")} />
        </section>
    );
}
