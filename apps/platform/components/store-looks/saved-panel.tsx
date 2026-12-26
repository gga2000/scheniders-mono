"use client";

import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { KeptList } from "./kept-list";
import { LookPanel } from "./look-panel";
import { doneThings } from "./shop-things";

/** The look waits in the editor: customers see what they saw before. */
export function SavedPanel({ open, goingBack, onBack }: {
    /** The shop has customers who see it already. */
    open: boolean;
    goingBack: boolean;
    onBack: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <LookPanel
            title={t("looks.saved")}
            line={<p dir={dir} className="text-left">{open ? t("looks.saved.body") : t("looks.saved.closed")}</p>}
            act={
                <>
                    <QuietLink href="/store/edit" className="looks-go w-full">{t("looks.saved.go")}</QuietLink>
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
