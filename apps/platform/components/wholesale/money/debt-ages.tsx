"use client";

import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import { debtAges, type Age } from "@/lib/wholesale/night";
import type { Money } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { Amount } from "../amount";
import { CARD, DISPLAY } from "../look";
import { ShopName } from "../shop-name";

/** The oldest stands first: it is the one to look at. */
const SHOWN: readonly Age[] = ["old", "month", "new"];
const COLOR: Record<Age, string> = { old: "bg-[#d91f36]", month: "bg-[#ffb45c]", new: "bg-[#3a322c] dark:bg-[#8d8076]" };
const NAMED = 4;

/** How long the money has been out with the shops. */
export function DebtAges({ money }: { money: Money }) {
    const { t } = useLanguage();
    const ages = debtAges(money);
    const title: Record<Age, string> = { old: t("wholesale.age.old"), month: t("wholesale.age.month"), new: t("wholesale.age.new") };
    const some = SHOWN.filter((age) => ages[age].owed > 0);
    return (
        <section className={cn(CARD, "px-5 pb-5 pt-4")}>
            <h2 className={cn("text-[21px] font-bold text-foreground", DISPLAY)}>{t("wholesale.money.ages")}</h2>
            <div aria-hidden="true" className="mt-3 flex h-[22px] gap-1 overflow-hidden rounded-[9px] bg-[#f1ebdf] dark:bg-white/[0.08]">
                {some.map((age) => <i key={age} className={cn("min-w-1.5", COLOR[age])} style={{ flex: `${ages[age].owed} 1 0` }} />)}
            </div>
            <div className="mt-4 grid gap-x-8 gap-y-5 md:grid-cols-3">
                {SHOWN.map((age) => {
                    const { owed, shops } = ages[age];
                    return (
                        <section key={age} className="min-w-0">
                            <h3 className="flex items-center gap-2 text-[15px] font-semibold text-muted-foreground"><i className={cn("size-3.5 rounded-[5px]", COLOR[age])} />{title[age]}</h3>
                            <p className={cn("mt-0.5 text-[28px] font-bold leading-tight text-foreground", DISPLAY)}><Amount value={owed} /></p>
                            <ul className="mt-2 border-t border-(--card-border) pt-1.5">
                                {shops.slice(0, NAMED).map((shop) => (
                                    <li key={shop.id}>
                                        <QuietLink href={`/wholesale/shops/${shop.id}`} className="flex min-h-11 items-center justify-between gap-3 hover:underline hover:underline-offset-4">
                                            <ShopName name={shop.name} className="text-base" />
                                            <Amount value={shop.owed} className={cn("font-bold text-foreground", DISPLAY)} />
                                        </QuietLink>
                                    </li>
                                ))}
                                {shops.length > NAMED && <li><QuietLink href="/wholesale/shops" className="inline-flex min-h-11 items-center text-sm font-semibold text-muted-foreground hover:underline hover:underline-offset-4">{t("wholesale.money.others", { count: shops.length - NAMED })}</QuietLink></li>}
                                {!shops.length && <li className="py-2.5 text-sm font-medium text-muted-foreground">{t("wholesale.money.none")}</li>}
                            </ul>
                        </section>
                    );
                })}
            </div>
        </section>
    );
}
