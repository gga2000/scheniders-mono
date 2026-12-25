"use client";

import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import { AboutLook } from "./about-look";
import { AskForChange } from "./ask-for-change";

/** Beside the look the shop has now. */
export function NowPanel({ look, suits }: { look: WallLook; suits: boolean }) {
    const { t } = useLanguage();
    return (
        <AboutLook
            look={look}
            suits={suits}
            act={
                <>
                    <p className="text-center font-semibold">{t("looks.is.now")}</p>
                    <QuietLink href="/store/edit" className="looks-quiet w-full">{t("looks.edit")}</QuietLink>
                </>
            }
        >
            <AskForChange look={look} className="mt-auto" />
        </AboutLook>
    );
}
