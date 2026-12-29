"use client";

import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import { AboutLook } from "./about-look";
import { AskForChange } from "./ask-for-change";

/** Beside a look the merchant put in the editor and has not published. */
export function WaitingPanel({ look, suits }: { look: WallLook; suits: boolean }) {
    const { t } = useLanguage();
    return (
        <AboutLook
            look={look}
            suits={suits}
            act={
                <>
                    <p className="text-center font-semibold">{t("looks.is.waiting")}</p>
                    <QuietLink href="/store/edit" className="looks-go w-full">{t("looks.waiting.go")}</QuietLink>
                </>
            }
        >
            <AskForChange look={look} className="mt-auto" />
        </AboutLook>
    );
}
