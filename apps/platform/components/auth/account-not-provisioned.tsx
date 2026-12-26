"use client";

import Link from "next/link";
import { LogOut, RefreshCw, Store } from "lucide-react";
import { AuthCardHeading, AuthCardShell } from "@/components/auth/auth-card-shell";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { SIGNUP_WITH_GOOGLE } from "@/lib/signup-paths";

/**
 * Shown when someone is signed in but no shop was found for the account. A profile
 * read that failed on a weak connection lands here too, so trying again comes first.
 * `withGoogle`: the account came with Google, which can open a shop of its own.
 */
export function AccountNotProvisioned({ email, withGoogle, onSignOut }: { email?: string | null; withGoogle: boolean; onSignOut: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();

    return (
        <AuthCardShell showBack={false}>
            <div className="px-6 pb-8 pt-3 sm:px-8">
                <AuthCardHeading
                    icon={<Store className="h-5 w-5" aria-hidden="true" />}
                    title={t("auth.missing.title")}
                    subtitle={t("auth.missing.body")}
                />
                {email && (
                    <p className="mt-5 truncate rounded-2xl border border-[#ECE8DD] bg-[#FAF8F3] px-4 py-3 text-[14px] font-medium text-[#1E1E1E]" title={email}>
                        {email}
                    </p>
                )}
                <p dir={dir} className="mt-4 text-left text-[14px] leading-relaxed text-[#6B665C]">{t("auth.missing.help")}</p>
                <div className="mt-6 space-y-3">
                    <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1E1E1E] text-[15px] font-semibold text-white transition-opacity hover:opacity-90"
                    >
                        <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        <bdi>{t("auth.denied.retry")}</bdi>
                    </button>
                    {withGoogle && (
                        <Link
                            href={SIGNUP_WITH_GOOGLE}
                            data-testid="open-shop-with-google"
                            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-[#1E1E1E] text-[14px] font-semibold text-[#1E1E1E] transition-colors hover:bg-[#FAF8F3]"
                        >
                            <Store className="h-4 w-4" aria-hidden="true" />
                            <bdi>{t("auth.missing.openShop")}</bdi>
                        </Link>
                    )}
                    <button
                        type="button"
                        onClick={onSignOut}
                        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-[#E2DCCF] text-[14px] font-semibold text-[#1E1E1E] transition-colors hover:bg-[#FAF8F3]"
                    >
                        <LogOut className="h-4 w-4" aria-hidden="true" />
                        <bdi>{t("auth.missing.signOut")}</bdi>
                    </button>
                </div>
            </div>
        </AuthCardShell>
    );
}
