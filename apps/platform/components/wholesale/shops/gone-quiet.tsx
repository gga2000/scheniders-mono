"use client";

import { MessageCircle } from "lucide-react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import { goneQuiet } from "@/lib/wholesale/shops-view";
import type { Home } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { CARD, DISPLAY, FILL_BUTTON } from "../look";
import { ShopName } from "../shop-name";
import { useWholesaleWindow } from "../window-context";

/** Shops that used to come and stopped. Nobody quiet: nothing is shown. */
export function GoneQuiet({ home }: { home: Home }) {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const quiet = goneQuiet(home).slice(0, 2);
    if (!quiet.length) return null;
    return (
        <section className={cn(CARD, "px-5 pb-2 pt-4")}>
            <h2 className={cn("text-[21px] font-bold leading-tight text-foreground", DISPLAY)}>{t("wholesale.quiet.title")}</h2>
            <ul className="mt-1 divide-y divide-(--card-border)">
                {quiet.map(({ shop, days }) => (
                    <li key={shop.id} className="flex min-h-[67px] items-center gap-3 py-2.5">
                        <QuietLink href={`/wholesale/shops/${shop.id}`} className="min-w-0 flex-1 hover:underline hover:underline-offset-4">
                            <ShopName name={shop.name} />
                            <span className="[unicode-bidi:plaintext] block text-sm md:truncate font-medium text-muted-foreground">{t("wholesale.quiet.usual", { count: shop.usual_days ?? 0 })}</span>
                        </QuietLink>
                        <span className={cn("text-xl font-bold text-foreground", DISPLAY)}>{t("wholesale.n.days", { count: days })}</span>
                        {mayWrite && <button type="button" onClick={() => open({ kind: "message", shopId: shop.id, about: "greet" })} className={FILL_BUTTON}><MessageCircle className="size-4" aria-hidden="true" />{t("wholesale.quiet.greet")}</button>}
                    </li>
                ))}
            </ul>
        </section>
    );
}
