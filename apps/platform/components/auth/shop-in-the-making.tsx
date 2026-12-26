"use client";

import { NewShopPhone } from "@/components/auth/new-shop-phone";
import { HillStage } from "@/components/shared/hill-stage";
import { useLanguage } from "@/hooks/use-language";
import type { ShopLook } from "@/lib/signup-draft";

interface ShopInTheMakingBandProps {
    look: ShopLook;
    name: string;
    /** The shop has its name: show what it sells. */
    named: boolean;
}

/** The shop itself on a phone's screen, over the question: its top, where the name is, changing with every answer. */
export function ShopInTheMakingBand({ look, name, named }: ShopInTheMakingBandProps) {
    const { t } = useLanguage();
    return (
        <section aria-label={t("signup.look.title")} data-testid="signup-shop-in-the-making-band">
            <HillStage className="flex h-52 justify-center pt-5">
                <NewShopPhone look={look} name={name} width={290} showProducts={named} />
            </HillStage>
        </section>
    );
}
