"use client";

import { PlanLockedRow } from "@/components/plans/plan-gate";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import { AboutLook } from "./about-look";
import { AskForChange } from "./ask-for-change";
import { KeptList } from "./kept-list";
import { keptThings } from "./shop-things";

/** Beside a look's preview shop: what stays when the shop changes into it, and
 *  the way to see the merchant's own shop in it. */
export function DemoPanel({ look, suits, locked, onTry }: { look: WallLook; suits: boolean; locked: boolean; onTry: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <AboutLook
            look={look}
            suits={suits}
            act={
                <>
                    <button type="button" onClick={onTry} className="looks-go w-full">{t("looks.try")}</button>
                    <p dir={dir} className="text-center text-[15px] text-(--looks-soft)">{t("looks.try.note")}</p>
                    {locked && <PlanLockedRow feature="store.looks" />}
                </>
            }
        >
            <KeptList title={t("looks.stays")} things={keptThings(t)} />
            <AskForChange look={look} className="mt-auto" />
        </AboutLook>
    );
}
