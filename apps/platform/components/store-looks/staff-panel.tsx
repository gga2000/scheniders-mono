"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import { AboutLook } from "./about-look";

/** Beside a look's preview shop, for someone of the team: looking is open to
 *  them, choosing is the admin's. */
export function StaffPanel({ look, suits }: { look: WallLook; suits: boolean }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return <AboutLook look={look} suits={suits} act={<p dir={dir} className="text-left text-(--looks-soft)">{t("looks.admin")}</p>} />;
}
