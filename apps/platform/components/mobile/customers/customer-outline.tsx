"use client";

import { InkHead } from "@/components/mobile/shell/ink-head";
import { PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { useLanguage, useTextDir } from "@/hooks/use-language";

/** One customer's page before they are in: the same layers, empty. */
export function PhoneCustomerOutline({ onBack = () => window.history.back() }: { onBack?: () => void }) {
    const { t } = useLanguage();
    return (
        <div dir={useTextDir()} data-testid="phone-customer-loading" className="flex min-h-dvh flex-col" style={{ background: PHONE_LOOK.ink }}>
            <InkHead title={null} name={t("common.loading")} onBack={onBack} />
            <div role="status" className="px-5 pb-5 pt-2">
                <div className="flex items-center gap-4"><span className="h-[72px] w-[72px] rounded-[24px] bg-white/12" /><span className="space-y-3"><span className="block h-6 w-40 rounded-full bg-white/12" /><span className="block h-4 w-28 rounded-full bg-white/10" /></span></div>
                <span className="mt-4 block h-[70px] rounded-[22px] bg-white/[0.08]" />
            </div>
            <div className="grid flex-1 grid-cols-3 content-start gap-2 rounded-t-[28px] bg-[var(--card-bg)] px-4 pt-4">
                {Array.from({ length: 3 }, (_, index) => <span key={index} className="h-[84px] rounded-[24px] bg-foreground/[0.045]" />)}
                <span className="col-span-3 h-16 rounded-[24px] bg-foreground/[0.045]" />
                <span className="col-span-3 mt-6 h-56 rounded-[24px] bg-foreground/[0.045]" />
            </div>
        </div>
    );
}
