"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { storeAddress } from "@scheniders/shared/store-address";
import { AuthCardShell } from "@/components/auth/auth-card-shell";
import { AuthHero } from "@/components/auth/auth-hero";
import { SignupCinema } from "@/components/auth/signup-cinema/signup-cinema";
import { WaitingShop, type NewShop } from "@/components/auth/waiting-shop";
import { useSignupDraft } from "@/hooks/use-signup-draft";
import { useIsMobile } from "@/hooks/use-mobile";
import { useHydrated } from "@/hooks/use-sidebar-collapsed";
import type { GoogleAtSignup } from "@/hooks/use-signup-google";
import { packIdFor } from "@/lib/business-types";
import { publicEnv } from "@/lib/env-public";
import type { ShopLooks } from "@/lib/signup-draft";
import type { SignupHandover } from "@/lib/signup-handover";
import { SignupForm } from "./signup-form";

const ShopInTheMakingBand = dynamic(() => import("@/components/auth/shop-in-the-making").then((m) => m.ShopInTheMakingBand), {
    ssr: false,
    // As tall as the drawing it waits for, so the question under it stays where it is.
    loading: () => (
        <div className="h-52">
            <AuthHero variant="signup" />
        </div>
    ),
});

/**
 * The sign-up page. Beside the questions, on a computer: Fermi's ready shops
 * from the first moment (SignupCinema), and once the shop exists the live one
 * while they open the email. A phone has the promise over
 * the first question, the shop over the next ones (the first is a long list,
 * and nothing may move under the thumb), and the live one under the email card
 * (SignupForm).
 */
export function SignupStage({ handover, startId, google, looks }: {
    handover: SignupHandover;
    /** The unfinished visit a come-back link opened. */
    startId: string | null;
    google: GoogleAtSignup;
    looks: ShopLooks;
}) {
    const draft = useSignupDraft(handover, google.email !== null || google.failed);
    const [shop, setShop] = useState<NewShop | null>(null);
    const isDesktop = !useIsMobile(1024);
    // The server cannot measure the window, so its page carries both sides and CSS shows the right one until the browser has.
    const measured = useHydrated();

    const look = looks[packIdFor(draft.sells) ?? ""];
    const name = draft.name.trim();
    const { slug } = draft.address;
    const address = slug === "" ? null : storeAddress(slug, publicEnv.NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN);
    const aside = (
        <>
            {(isDesktop || !measured) && (
                <div className="hidden h-full lg:block">
                    {shop ? <WaitingShop {...shop} /> : <SignupCinema name={name} address={address} />}
                </div>
            )}
            {(!isDesktop || !measured) && (
                <div className="lg:hidden">
                    {look && !shop && draft.step !== "sells" ? <ShopInTheMakingBand look={look} name={name} named={draft.step !== "shop"} /> : <AuthHero variant="signup" />}
                </div>
            )}
        </>
    );
    return (
        <AuthCardShell showBack={false} aside={aside} bare>
            <SignupForm handover={handover} startId={startId} googleAtSignup={google} draft={draft} onShopReady={setShop} />
        </AuthCardShell>
    );
}
