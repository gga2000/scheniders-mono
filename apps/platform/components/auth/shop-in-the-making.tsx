"use client";

import Image from "next/image";
import { balooArabic, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { NewShopPhone } from "@/components/auth/new-shop-phone";
import { HillStage } from "@/components/shared/hill-stage";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { ShopLook } from "@/lib/signup-draft";
import { cn } from "@/lib/utils";

interface ShopInTheMakingProps {
    look: ShopLook;
    name: string;
    /** `noon.usefermi.com`, or null until there is a name to make one from. */
    address: string | null;
    /** The shop has its name: show what it sells. */
    named: boolean;
}

/**
 * Beside the sign-up questions on a wide screen: the shop itself, changing
 * with every answer, in the place where the real one stands once it exists
 * (WaitingShop).
 */
export function ShopInTheMaking({ look, name, address, named }: ShopInTheMakingProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <section aria-label={t("signup.look.title")} data-testid="signup-shop-in-the-making" className={cn(balooArabic.variable, "h-full animate-fade-in")}>
            <HillStage className="flex h-full flex-col px-12 pt-10">
                <Image src="/brand/fermi-wordmark.svg" alt="Fermi" width={92} height={28} unoptimized className="self-start brightness-0 invert" />
                <div className="mt-[5vh] flex flex-col items-start gap-5">
                    <h2 dir={dir} className={cn(FERMI_DISPLAY, "text-[clamp(48px,5vw,80px)] font-extrabold leading-[1.1]")}>
                        {t("signup.look.title")}
                    </h2>
                    {/* Holds its place, so the phone does not jump when the address comes. */}
                    <span className="flex h-11 max-w-full items-center">
                        {address !== null && (
                            <span dir="ltr" className="inline-flex h-11 max-w-full animate-pop-in items-center truncate rounded-full bg-white px-5 text-[15px] font-semibold text-[#1d1715]">
                                {address}
                            </span>
                        )}
                    </span>
                </div>
                <div className="mt-10 flex min-h-0 flex-1 justify-center">
                    <NewShopPhone look={look} name={name} width={330} showProducts={named} />
                </div>
            </HillStage>
        </section>
    );
}

/** The same shop on a phone's screen, over the question: its top, where the name is. */
export function ShopInTheMakingBand({ look, name, named }: Omit<ShopInTheMakingProps, "address">) {
    const { t } = useLanguage();
    return (
        <section aria-label={t("signup.look.title")} data-testid="signup-shop-in-the-making-band">
            <HillStage className="flex h-52 justify-center pt-5">
                <NewShopPhone look={look} name={name} width={290} showProducts={named} />
            </HillStage>
        </section>
    );
}
