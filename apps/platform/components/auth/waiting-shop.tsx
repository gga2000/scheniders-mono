"use client";

import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { balooArabic, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { HillStage } from "@/components/shared/hill-stage";
import { LiveShopPhone } from "@/components/shared/live-shop-phone";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useStorefrontUrl } from "@/hooks/use-storefront-url";
import { cn } from "@/lib/utils";

export interface NewShop {
    name: string;
    slug: string;
}

/** The shop's own address: opens it as a shopper sees it. */
function ShopAddress({ url, className }: { url: string; className?: string }) {
    const { t } = useLanguage();
    return (
        <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            dir="ltr"
            aria-label={t("signup.shop.open")}
            data-testid="signup-shop-address"
            className={cn("inline-flex h-11 max-w-full items-center gap-2 rounded-full px-5 text-[15px] font-semibold", className)}
        >
            <span className="truncate">{url.replace(/^https?:\/\//, "")}</span>
            <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </a>
    );
}

/**
 * Beside "check your email" on a wide screen: the owner's shop, already live at
 * its own address since the moment they signed up (their name, their trade's
 * photos), in place of the promise that brought them here.
 */
export function WaitingShop({ name, slug }: NewShop) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const url = useStorefrontUrl(slug, null);
    return (
        <section aria-label={t("signup.shop.title")} data-testid="signup-waiting-shop" className={cn(balooArabic.variable, "h-full animate-fade-in")}>
            <HillStage className="flex h-full flex-col px-12 pt-10">
                <Image src="/brand/fermi-wordmark.svg" alt="Fermi" width={92} height={28} unoptimized className="self-start brightness-0 invert" />
                <div className="mt-[5vh] flex flex-col items-start gap-5">
                    <h2 dir={dir} className={cn(FERMI_DISPLAY, "text-[clamp(48px,5vw,80px)] font-extrabold leading-[1.1]")}>
                        {t("signup.shop.title")}
                    </h2>
                    <ShopAddress url={url} className="bg-white text-[#1d1715] transition-colors hover:bg-[#ffd29a]" />
                </div>
                <div className="mt-10 flex min-h-0 flex-1 justify-center">
                    <LiveShopPhone url={url} name={name} title={t("signup.shop.title")} width={330} stroll />
                </div>
            </HillStage>
        </section>
    );
}

/** The same shop on a phone's screen, under the email card. */
export function WaitingShopCard({ name, slug }: NewShop) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const url = useStorefrontUrl(slug, null);
    return (
        <section aria-label={t("signup.shop.title")} data-testid="signup-waiting-shop-card">
            <HillStage className="grid h-[430px] justify-items-center gap-4 rounded-3xl px-5 pt-6">
                <h2 dir={dir} className={cn(FERMI_DISPLAY, "text-3xl font-extrabold")}>
                    {t("signup.shop.title")}
                </h2>
                <ShopAddress url={url} className="bg-white text-[#1d1715]" />
                <LiveShopPhone url={url} name={name} title={t("signup.shop.title")} width={250} stroll />
            </HillStage>
        </section>
    );
}
