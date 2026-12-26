"use client";

import { PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { useLanguage, useTextDir } from "@/hooks/use-language";

/** The phone's product page before the product is in: the same three layers, empty. */
export function PhoneProductOutline() {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div dir={dir} role="status" aria-label={t("common.loading")} data-testid="phone-product-loading" className="flex min-h-dvh flex-col" style={{ background: PHONE_LOOK.ink, paddingTop: "var(--safe-area-top)" }}>
            <div className="flex h-[60px] items-center px-3"><span className="h-11 w-11 rounded-full bg-white/12" /></div>
            <div className="mt-1 h-[248px] px-4"><span className="mx-auto block h-full w-[248px] rounded-[28px] bg-white/10" /></div>
            <div className="mt-4 px-5 pb-5"><span className="block h-9 w-52 rounded-full bg-white/10" /></div>
            <div className="grid flex-1 grid-cols-[3fr_2fr] content-start gap-2.5 rounded-t-[28px] bg-[var(--card-bg)] px-4 pt-4">
                <span className="h-[124px] rounded-[24px] bg-foreground/[0.045]" />
                <span className="h-[124px] rounded-[24px] bg-foreground/[0.045]" />
                <span className="col-span-2 mt-3.5 h-[150px] rounded-[24px] bg-foreground/[0.045]" />
            </div>
        </div>
    );
}
