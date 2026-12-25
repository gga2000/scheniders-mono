import { useCallback, useState } from "react";
import { onTheWay } from "@/lib/merchant-guide/route";
import type { PagedFoundationStep } from "@/lib/merchant-guide/steps";

/**
 * A merchant who opens a page that is not on the way to the step is looking
 * around their new app, not lost: the guide folds into its pill and the page
 * stays bright, until they press the pill or walk back onto the way (Ali's
 * vote, 24 Dec). The page a step starts on keeps the light, because that is
 * where the way begins.
 */
export function useLookAround(step: PagedFoundationStep | null, pathname: string): { looking: boolean; resume: () => void } {
    const [seen, setSeen] = useState({ step, pathname, looking: false });
    let now = seen;
    if (seen.step !== step || seen.pathname !== pathname) {
        now = { step, pathname, looking: step !== null && seen.step === step && !onTheWay(step, pathname) };
        setSeen(now);
    }
    const resume = useCallback((): void => setSeen({ step, pathname, looking: false }), [step, pathname]);
    return { looking: now.looking, resume };
}
