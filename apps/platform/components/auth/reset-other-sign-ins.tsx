"use client";

import { useEffect, useState } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatDate } from "@/lib/utils";
import { loadOtherSignIns, removeSignIn, type OtherSignIn } from "@/lib/sign-in-identities";

function providerName(provider: string, t: (key: string) => string): string {
    if (provider === "google") return "Google";
    if (provider === "phone") return t("pwreset.done.providerPhone");
    return provider.charAt(0).toUpperCase() + provider.slice(1);
}

/**
 * After a forgot-password reset, on the new-password page: every way into
 * the account besides its email and password (a linked Google account, a
 * phone), each with who it belongs to and a Remove. The new password does
 * not take these off, and a thief who held a session may have linked their
 * own Google account, so the owner is told plainly to remove what they did
 * not add. The account's only way in, and one with the account's own email,
 * stay (lib/sign-in-identities.ts). Shows nothing when there is none.
 */
export function ResetOtherSignIns() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [signIns, setSignIns] = useState<OtherSignIn[] | "failed" | null>(null);
    const [removing, setRemoving] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        loadOtherSignIns().then(setSignIns, () => setSignIns("failed"));
    }, []);

    const reload = () => {
        setSignIns(null);
        loadOtherSignIns().then(setSignIns, () => setSignIns("failed"));
    };

    const remove = async (signIn: OtherSignIn) => {
        setError(null);
        setRemoving(signIn.identity.identity_id);
        const removed = await removeSignIn(signIn.identity);
        setRemoving(null);
        if (!removed.ok) {
            setError(t("pwreset.done.otherRemoveFailed"));
            return;
        }
        // Read again: what is left, and whether the last one may still go.
        reload();
    };

    if (signIns === null) {
        return (
            <div className="flex justify-center py-2" role="status" aria-label={t("pwreset.done.otherTitle")}>
                <Loader2 className="h-4 w-4 animate-spin text-[#8A847A]" aria-hidden />
            </div>
        );
    }
    if (signIns === "failed") {
        return (
            <div className="space-y-2 rounded-2xl border border-[#F4C7CF] bg-[#FCEEF1] p-3.5 text-left" data-testid="other-sign-ins">
                <p role="alert" dir={dir} className="text-[13px] text-[#1E1E1E]">{t("pwreset.done.otherFailed")}</p>
                <button type="button" onClick={reload} className="text-[13px] font-semibold underline underline-offset-2">
                    {t("pwreset.done.otherRetry")}
                </button>
            </div>
        );
    }
    if (signIns.length === 0) return null;

    return (
        <div className="space-y-3 rounded-2xl border border-[#ECE8DD] bg-white p-3.5 text-left" data-testid="other-sign-ins">
            <div className="space-y-1">
                <p dir={dir} className="flex items-center gap-2 text-[13px] font-semibold text-[#1E1E1E]">
                    <KeyRound className="h-4 w-4 shrink-0 text-[#8A847A]" aria-hidden />
                    {t("pwreset.done.otherTitle")}
                </p>
                <p dir={dir} className="text-[13px] leading-relaxed text-[#3B3833]">{t("pwreset.done.otherBody")}</p>
            </div>
            <ul className="space-y-2">
                {signIns.map((signIn) => (
                    <li
                        key={signIn.identity.identity_id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#ECE8DD] bg-[#FAF8F3] px-3 py-2.5"
                    >
                        <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-[#1E1E1E]">{providerName(signIn.provider, t)}</p>
                            {signIn.account && (
                                <p dir="ltr" className="break-all text-[12px] text-[#6B6760]">{signIn.account}</p>
                            )}
                            {signIn.addedAt && (
                                <p dir={dir} className="text-[12px] text-[#8A847A]">
                                    {t("pwreset.done.otherAdded", { date: formatDate(signIn.addedAt) })}
                                </p>
                            )}
                        </div>
                        {signIn.removable ? (
                            <button
                                type="button"
                                onClick={() => remove(signIn)}
                                disabled={removing !== null}
                                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E7E2D6] bg-white px-3 text-[13px] font-semibold text-[#1E1E1E] transition-colors hover:bg-[#F1EDE4] disabled:opacity-50"
                            >
                                {removing === signIn.identity.identity_id ? (
                                    <>
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                                        {t("pwreset.done.otherRemoving")}
                                    </>
                                ) : (
                                    t("pwreset.done.otherRemove")
                                )}
                            </button>
                        ) : (
                            <p dir={dir} className="max-w-[9rem] shrink-0 text-[12px] text-[#8A847A]">
                                {t(signIn.usesAccountEmail ? "pwreset.done.otherAccountEmail" : "pwreset.done.otherOnly")}
                            </p>
                        )}
                    </li>
                ))}
            </ul>
            {error && (
                <p role="alert" dir={dir} className="text-[13px] text-red-700">{error}</p>
            )}
        </div>
    );
}
