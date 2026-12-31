"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import { useSentListsCount } from "@/hooks/use-sent-lists-count";
import { cn } from "@/lib/utils";

/** A phone has no side menu, so the five wholesale pages stand over each of them. */
export function PhoneTabs() {
    const { t } = useLanguage();
    const pathname = usePathname();
    const sent = useSentListsCount();
    const strip = useRef<HTMLElement>(null);
    // On a narrow phone the last page's name stands past the edge.
    useEffect(() => {
        strip.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }, [pathname]);
    const tabs = [
        ["/wholesale/shops", t("nav.wholesaleShops")],
        ["/wholesale/lists", t("nav.wholesaleLists")],
        ["/wholesale/money", t("nav.wholesaleMoney")],
        ["/wholesale/sides", t("nav.wholesaleSides")],
        ["/wholesale/goods", t("nav.wholesaleGoods")],
    ] as const;
    if (!tabs.some(([href]) => href === pathname)) return null;
    return (
        <nav ref={strip} aria-label={t("nav.groupWholesale")} className="-mx-4 flex scroll-px-4 gap-1 overflow-x-auto px-4 [scrollbar-width:none] md:hidden">
            {tabs.map(([href, name]) => (
                <QuietLink
                    key={href}
                    href={href}
                    aria-current={href === pathname ? "page" : undefined}
                    className={cn("inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-[15px] font-bold", href === pathname ? "bg-foreground text-(--background)" : "bg-[#e7decf] dark:bg-white/[0.1] text-foreground")}
                >
                    {name}
                    {sent > 0 && href === "/wholesale/lists" && <span aria-label={t("wholesale.sent.waiting", { count: sent })} className="ms-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#d91f36] px-1 text-xs text-white tabular-nums">{sent}</span>}
                </QuietLink>
            ))}
        </nav>
    );
}
