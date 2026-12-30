"use client";

import { usePathname } from "next/navigation";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** A phone has no side menu, so the four wholesale pages stand over each of them. */
export function PhoneTabs() {
    const { t } = useLanguage();
    const pathname = usePathname();
    const tabs = [
        ["/wholesale/shops", t("nav.wholesaleShops")],
        ["/wholesale/lists", t("nav.wholesaleLists")],
        ["/wholesale/money", t("nav.wholesaleMoney")],
        ["/wholesale/goods", t("nav.wholesaleGoods")],
    ] as const;
    if (!tabs.some(([href]) => href === pathname)) return null;
    return (
        <nav aria-label={t("nav.groupWholesale")} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] md:hidden">
            {tabs.map(([href, name]) => (
                <QuietLink
                    key={href}
                    href={href}
                    aria-current={href === pathname ? "page" : undefined}
                    className={cn("inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-bold", href === pathname ? "bg-foreground text-(--background)" : "bg-[#e7decf] dark:bg-white/[0.1] text-foreground")}
                >
                    {name}
                </QuietLink>
            ))}
        </nav>
    );
}
