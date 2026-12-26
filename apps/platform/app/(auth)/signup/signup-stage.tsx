"use client";

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { storeAddress } from "@scheniders/shared/store-address";
import { AuthCardShell } from "@/components/auth/auth-card-shell";
import { AuthHero } from "@/components/auth/auth-hero";
import { WaitingShop, type NewShop } from "@/components/auth/waiting-shop";
import { useSignupDraft } from "@/hooks/use-signup-draft";
import { useIsMobile } from "@/hooks/use-mobile";
import type { GoogleAtSignup } from "@/hooks/use-signup-google";
import { packIdFor } from "@/lib/business-types";
import { publicEnv } from "@/lib/env-public";
import type { ShopLooks, SignupTemplates } from "@/lib/signup-draft";
import type { SignupHandover } from "@/lib/signup-handover";
import { SignupForm } from "./signup-form";

/** As tall on a phone as the drawing it waits for (ShopInTheMakingBand), so the question under it stays where it is. */
const Drawing = () => (
    <div className="h-52 lg:h-full">
        <AuthHero variant="signup" />
    </div>
);
// Fetched once a kind of shop is picked, so the first question does not wait for the film.
const SignupCinema = dynamic(() => import("@/components/auth/signup-cinema/signup-cinema").then((m) => m.SignupCinema), {
    ssr: false,
    loading: Drawing,
});
const ShopInTheMakingBand = dynamic(() => import("@/components/auth/shop-in-the-making").then((m) => m.ShopInTheMakingBand), {
    ssr: false,
    loading: Drawing,
});

/**
 * The sign-up page: the promise beside the first question, then a scene
 * of film for every question with ready templates in it, and once it exists the live shop while
 * they open the email. A phone gets the shop over the question from the second
 * one on (the first is a long list, and nothing may move under the thumb), and
 * the live one under the email card (SignupForm).
 */
export function SignupStage({ handover, google, looks, templates }: {
    handover: SignupHandover;
    google: GoogleAtSignup;
    looks: ShopLooks;
    templates: SignupTemplates;
}) {
    const draft = useSignupDraft(handover);
    const [shop, setShop] = useState<NewShop | null>(null);
    const isDesktop = !useIsMobile(1024);

    const trade = draft.sells[0];
    const look = looks[packIdFor(draft.sells) ?? ""];
    const making = { name: draft.name.trim(), named: draft.step === "account" };
    const { slug } = draft.address;
    let aside: ReactNode = <AuthHero variant="signup" />;
    if (shop && isDesktop) {
        aside = <WaitingShop {...shop} />;
    } else if (trade && isDesktop) {
        const address = slug === "" ? null : storeAddress(slug, publicEnv.NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN);
        aside = <SignupCinema step={draft.step} trade={trade} templates={templates} name={making.name} address={address} />;
    } else if (look && !shop && draft.step !== "sells") {
        aside = <ShopInTheMakingBand look={look} {...making} />;
    }
    return (
        <AuthCardShell showBack={false} aside={aside} bare>
            <SignupForm handover={handover} googleAtSignup={google} draft={draft} onShopReady={setShop} />
        </AuthCardShell>
    );
}
