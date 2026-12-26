"use client";

import { useLanguage } from "@/hooks/use-language";

/** What the shop on the screen is: a look a new shop can open with. */
export function ReadyLine() {
    const { t } = useLanguage();
    return (
        <p dir="auto" className="sc-ready">
            {t("signup.film.ready")}
        </p>
    );
}
