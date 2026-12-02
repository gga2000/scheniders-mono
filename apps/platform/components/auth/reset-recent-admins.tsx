"use client";

import { useEffect, useState } from "react";
import { StepUpDialog } from "@/components/auth/step-up-dialog";
import { Loader2, ShieldAlert } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatDate } from "@/lib/utils";
import { loadRecentAdmins, removeRecentAdmin, type RecentAdmin } from "@/lib/recent-admins-client";

const keyOf = (admin: RecentAdmin) => `${admin.tenantId}:${admin.userId}`;

/**
 * After a forgot-password reset, on the new-password page, under the other
 * ways into the account: the admins added to the owner's shops in the last
 * 30 days, each with its shop and a Remove. A thief who held a session may
 * have made their own account an admin (security review round 3, R3-01),
 * and the new password does not take them out of the shop. Removed ones
 * stay on the list as removed. Shows nothing when there is none.
 */
export function ResetRecentAdmins() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [admins, setAdmins] = useState<RecentAdmin[] | "failed" | null>(null);
    const [removing, setRemoving] = useState<string | null>(null);
    const [removed, setRemoved] = useState<Set<string>>(() => new Set());
    const [error, setError] = useState<string | null>(null);
    // The admin whose removal waits for "Confirm it's you".
    const [confirming, setConfirming] = useState<RecentAdmin | null>(null);

    useEffect(() => {
        loadRecentAdmins().then(setAdmins, () => setAdmins("failed"));
    }, []);

    const reload = () => {
        setAdmins(null);
        loadRecentAdmins().then(setAdmins, () => setAdmins("failed"));
    };

    const remove = async (admin: RecentAdmin, stepUpToken?: string) => {
        setError(null);
        setRemoving(keyOf(admin));
        const result = await removeRecentAdmin(admin, stepUpToken);
        setRemoving(null);
        if (!result.ok && result.reason === "step_up") {
            setConfirming(admin);
            return;
        }
        if (!result.ok) {
            setError(t("pwreset.done.adminsRemoveFailed"));
            return;
        }
        setRemoved((current) => new Set(current).add(keyOf(admin)));
    };

    if (admins === null) {
        return (
            <div className="flex justify-center py-2" role="status" aria-label={t("pwreset.done.adminsTitle")}>
                <Loader2 className="h-4 w-4 animate-spin text-[#8A847A]" aria-hidden />
            </div>
        );
    }
    if (admins === "failed") {
        return (
            <div className="space-y-2 rounded-2xl border border-[#F4C7CF] bg-[#FCEEF1] p-3.5 text-left" data-testid="recent-admins">
                <p role="alert" dir={dir} className="text-[13px] text-[#1E1E1E]">{t("pwreset.done.adminsFailed")}</p>
                <button type="button" onClick={reload} className="text-[13px] font-semibold underline underline-offset-2">
                    {t("pwreset.done.otherRetry")}
                </button>
            </div>
        );
    }
    if (admins.length === 0) return null;

    const shops = new Set(admins.map((admin) => admin.tenantId));

    return (
        <div className="space-y-3 rounded-2xl border border-[#ECE8DD] bg-white p-3.5 text-left" data-testid="recent-admins">
            <div className="space-y-1">
                <p dir={dir} className="flex items-center gap-2 text-[13px] font-semibold text-[#1E1E1E]">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-[#8A847A]" aria-hidden />
                    {t("pwreset.done.adminsTitle")}
                </p>
                <p dir={dir} className="text-[13px] leading-relaxed text-[#3B3833]">{t("pwreset.done.adminsBody")}</p>
            </div>
            <ul className="space-y-2">
                {admins.map((admin) => {
                    const key = keyOf(admin);
                    const gone = removed.has(key);
                    return (
                        <li key={key} className="flex items-center justify-between gap-3 rounded-xl border border-[#ECE8DD] bg-[#FAF8F3] px-3 py-2.5">
                            <div className="min-w-0">
                                <p className="text-[13px] font-semibold text-[#1E1E1E]" dir="auto">{admin.name ?? admin.email ?? ""}</p>
                                {admin.name && admin.email && (
                                    <p dir="ltr" className="break-all text-[12px] text-[#6B6760]">{admin.email}</p>
                                )}
                                {shops.size > 1 && admin.shop && (
                                    <p dir={dir} className="text-[12px] text-[#6B6760]">{t("pwreset.done.adminsShop", { shop: admin.shop })}</p>
                                )}
                                <p dir={dir} className="text-[12px] text-[#8A847A]">
                                    {t(`team.role.${admin.role}`, admin.role)} · {t("pwreset.done.adminsAdded", { date: formatDate(admin.addedAt) })}
                                </p>
                                {admin.extraPermissions > 0 && (
                                    <p dir={dir} className="text-[12px] text-[#8A847A]">{t("pwreset.done.adminsGrants", { count: String(admin.extraPermissions) })}</p>
                                )}
                            </div>
                            {gone ? (
                                <p dir={dir} className="max-w-[9rem] shrink-0 text-[12px] text-[#8A847A]">{t("pwreset.done.adminsRemoved")}</p>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => remove(admin)}
                                    disabled={removing !== null}
                                    className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E7E2D6] bg-white px-3 text-[13px] font-semibold text-[#1E1E1E] transition-colors hover:bg-[#F1EDE4] disabled:opacity-50"
                                >
                                    {removing === key ? (
                                        <>
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                                            {t("pwreset.done.otherRemoving")}
                                        </>
                                    ) : (
                                        t("pwreset.done.otherRemove")
                                    )}
                                </button>
                            )}
                        </li>
                    );
                })}
            </ul>
            {error && (
                <p role="alert" dir={dir} className="text-[13px] text-red-700">{error}</p>
            )}
            {confirming && (
                <StepUpDialog
                    purpose="adminRevoke"
                    onClose={() => setConfirming(null)}
                    onProven={(token) => {
                        const admin = confirming;
                        setConfirming(null);
                        void remove(admin, token);
                    }}
                />
            )}
        </div>
    );
}
