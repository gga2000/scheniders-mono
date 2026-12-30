"use client";

import { useState } from "react";
import { ArchiveRestore } from "lucide-react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import { useWholesalePress } from "@/hooks/use-wholesale";
import type { Home } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { CARD, FILL_BUTTON, LINK_BUTTON } from "../look";
import { ShopName } from "../shop-name";
import { useWholesaleWindow } from "../window-context";

/** Shops put away, folded under one line, each one press from coming back. */
export function AwayShops({ away }: { away: Home["away"] }) {
    const { t } = useLanguage();
    const { mayWrite } = useWholesaleWindow();
    const { press, busy } = useWholesalePress();
    const [open, setOpen] = useState(false);
    if (!away.length) return null;
    return (
        <section>
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={cn(LINK_BUTTON, "text-muted-foreground")}>{t("wholesale.away", { count: away.length })}</button>
            {open && (
                <ul className={cn(CARD, "mt-1 max-w-[560px] divide-y divide-(--card-border) px-5")}>
                    {away.map((shop) => (
                        <li key={shop.id} className="flex min-h-[62px] items-center gap-3 py-2">
                            <QuietLink href={`/wholesale/shops/${shop.id}`} className="min-w-0 flex-1 hover:underline hover:underline-offset-4"><ShopName name={shop.name} /></QuietLink>
                            {mayWrite && <button type="button" disabled={busy} onClick={() => void press((calls) => calls.markShop(shop.id, "bring_back"))} className={FILL_BUTTON}><ArchiveRestore className="size-4" aria-hidden="true" />{t("wholesale.away.back")}</button>}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
