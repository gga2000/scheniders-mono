"use client";

import Link from "next/link";
import { Fingerprint } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { ResetOtherSignIns } from "@/components/auth/reset-other-sign-ins";
import { ResetRecentAdmins } from "@/components/auth/reset-recent-admins";

function lockOutText(removed: number | null): string {
    if (removed === null) return "pwreset.done.passkeysKept";
    return removed === 0 ? "pwreset.done.othersSignedOut" : "pwreset.done.passkeysRemoved";
}

/**
 * On the new-password page once a forgot-password reset is done
 * (api/auth/password): says the other devices were signed out and the
 * passkeys went (they can be added again in Settings), or, when `removed` is
 * null, that they could not be taken off and an unknown device should be
 * removed by hand. Then the other ways into the account, to remove any the
 * owner did not add (components/auth/reset-other-sign-ins.tsx), and the
 * admins added to the owner's shops lately (components/auth/reset-recent-admins.tsx).
 */
export function ResetPasskeysNote({ removed }: { removed: number | null }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className="mt-6 space-y-4" data-testid="passkeys-removed">
            <p
                dir={dir}
                className="flex items-start gap-2 rounded-2xl border border-[#ECE8DD] bg-[#FAF8F3] p-3.5 text-left text-[13px] leading-relaxed text-[#3B3833]"
            >
                <Fingerprint className="mt-0.5 h-4 w-4 shrink-0 text-[#8A847A]" aria-hidden />
                {t(lockOutText(removed))}
            </p>
            <ResetOtherSignIns />
            <ResetRecentAdmins />
            <div className="grid grid-cols-2 gap-3">
                <Link
                    href="/settings"
                    className="inline-flex h-11 items-center justify-center rounded-2xl border border-[#E7E2D6] bg-white text-[14px] font-semibold text-[#1E1E1E] hover:bg-[#F1EDE4] transition-colors"
                >
                    {t("pwreset.done.openSettings")}
                </Link>
                <Link
                    href="/orders"
                    replace
                    className="inline-flex h-11 items-center justify-center rounded-2xl bg-[#1E1E1E] text-[14px] font-semibold text-white hover:bg-[#2D2D2D] transition-colors"
                >
                    {t("pwreset.done.continue")}
                </Link>
            </div>
        </div>
    );
}
