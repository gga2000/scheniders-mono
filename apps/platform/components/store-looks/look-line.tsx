"use client";

import { useLanguage } from "@/hooks/use-language";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import { useSay } from "./use-say";

/** Under a look's name: the kind of shop it was drawn for, and whether that is this one. */
export function LookLine({ look, suits }: { look: WallLook; suits: boolean }) {
    const { t } = useLanguage();
    const say = useSay();
    return (
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <bdi>{say(look.made_for_i18n)}</bdi>
            {suits && <span className="rounded-[10px] bg-(--looks-gold) px-2.5 py-0.5 text-sm font-semibold text-[#1d1715]">{t("looks.tag.suits")}</span>}
        </span>
    );
}
