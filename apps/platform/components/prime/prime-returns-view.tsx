"use client";

import { LayoutGrid } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { usePersistedToggle } from "@/hooks/use-persisted-toggle";
import { PrimeReturnsDesk } from "./prime-returns-desk";
import { PrimeReturnsTab } from "./prime-returns-tab";

/** «المرتجعات»: the new look with the map, and the earlier page one tap away for as long as this device wants it. */
export function PrimeReturnsView() {
    const { t } = useLanguage();
    const [old, toggleOld] = usePersistedToggle("prime:returns-earlier-look");
    return (
        <div className="flex flex-col gap-3">
            {old ? <PrimeReturnsTab /> : <PrimeReturnsDesk />}
            <button
                type="button"
                data-prime-returns-look={old ? "earlier" : "new"}
                onClick={toggleOld}
                className="inline-flex h-9 items-center gap-2 self-center rounded-full px-3.5 text-[13px] font-semibold text-muted transition-colors hover:bg-black/[0.04] hover:text-foreground dark:hover:bg-white/10"
            >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                {t(old ? "prime.returns.newLook" : "prime.returns.earlierLook")}
            </button>
        </div>
    );
}
