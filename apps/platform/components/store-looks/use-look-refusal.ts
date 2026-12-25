"use client";

import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { LookRefused } from "./use-store-looks";

/** Says why a look was not put on. What the plan does not open leads to the
 *  plans; anything else tells the shop stayed as it was. */
export function useLookRefusal(): (error: unknown) => void {
    const { t } = useLanguage();
    const showUpgrade = useUpgradeStore((s) => s.show);
    return (error) => {
        const refused = error instanceof LookRefused ? error : null;
        if (refused?.feature) showUpgrade(refused.feature);
        else if (refused?.reason === "draft_changed") toast.error(t("looks.error.moved"));
        else if (refused?.reason === "nothing_to_change") toast.error(t("looks.error.same"));
        else toast.error(t("looks.error.change"));
    };
}
