"use client";

import type { CSSProperties } from "react";
import { useLanguage } from "@/hooks/use-language";

/** At the foot of every shop: that it is theirs to open with and, from the moment they type it, their own name and address on it. */
export function Foot({ name, address }: { name: string; address: string | null }) {
    const { t } = useLanguage();
    if (!name) {
        return (
            <div className="sc-foot">
                <p dir="auto" className="sc-foot-ready">
                    {t("signup.film.ready")}
                </p>
            </div>
        );
    }
    return (
        <div className="sc-foot">
            <p dir="auto" data-testid="signup-shop-name" className="sc-foot-name" style={{ "--letters": name.length } as CSSProperties}>
                {name}
            </p>
            {address && (
                <p dir="ltr" className="sc-foot-address">
                    {address}
                </p>
            )}
        </div>
    );
}
