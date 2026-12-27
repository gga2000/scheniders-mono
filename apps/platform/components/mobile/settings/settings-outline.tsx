"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";

/** The phone's Settings while its code is on the way. */
export function SettingsOutline() {
    const { t } = useLanguage();
    return (
        <div dir={useTextDir()} role="status" aria-label={t("common.loading")} className="space-y-6 px-4 pb-6 pt-1">
            <span className="block h-12 rounded-full bg-(--card-bg)" />
            {[3, 4, 2].map((rows) => <div key={rows} className="rounded-[24px] bg-(--card-bg)" style={{ height: rows * 72 }} />)}
        </div>
    );
}
