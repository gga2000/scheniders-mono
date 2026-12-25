"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { KeptList } from "./kept-list";
import { LookPanel } from "./look-panel";
import { doneThings } from "./shop-things";

/** The look is the shop's now, for everyone to see. */
export function DonePanel({ storeUrl, goingBack, onBack }: { storeUrl: string; goingBack: boolean; onBack: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <LookPanel
            title={t("looks.done")}
            line={<p dir={dir} className="text-left">{t("looks.done.body")}</p>}
            act={
                <>
                    <a href={storeUrl} target="_blank" className="looks-go w-full">{t("looks.done.open")}</a>
                    <button type="button" disabled={goingBack} onClick={onBack} className="looks-quiet w-full">
                        {goingBack ? t("looks.back.busy") : t("looks.done.back")}
                    </button>
                </>
            }
        >
            <KeptList things={doneThings(t)} />
        </LookPanel>
    );
}
