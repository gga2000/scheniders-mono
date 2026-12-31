"use client";

import { useLanguage } from "@/hooks/use-language";
import { useWholesaleHome } from "@/hooks/use-wholesale";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { shutAgain } from "@/lib/wholesale/shutter";

/** The shutter over the goods of every shop's page: down until a time the shops are told, up by hand. */
export function useShutter() {
    const { t } = useLanguage();
    const { press, said, busy } = useWholesaleMoves();
    const shut = useWholesaleHome().data?.shut ?? null;

    const lift = async (): Promise<void> => {
        if (!shut || !(await press((calls) => calls.setShutter(null)))) return;
        said(t("wholesale.shut.didLift"), () => void press((calls) => calls.setShutter(shutAgain(shut.until, new Date()))));
    };
    /** Down, or a new time while it is down. */
    const drop = async (until: Date): Promise<boolean> => {
        if (!(await press((calls) => calls.setShutter(until)))) return false;
        said(t(shut ? "wholesale.shut.didTime" : "wholesale.shut.didDrop"), () => void press((calls) => calls.setShutter(shut && shutAgain(shut.until, new Date()))));
        return true;
    };
    return { shut, lift, drop, busy };
}
