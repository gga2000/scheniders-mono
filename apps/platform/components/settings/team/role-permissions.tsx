"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { toggleRolePermissionAction } from "@/app/actions/permissions";
import { supabase } from "@/lib/supabase";
import { PERMISSION_CATEGORIES, TENANT_ROLES } from "@/lib/permissions";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { SummaryCard } from "@/components/finances/summary/summary-card";

interface RolePermission {
    role: string;
    permission: string;
}

/** What each role may do, one tick per action. The admin role has everything and cannot be cut. */
export function RolePermissions() {
    const { t } = useLanguage();
    const dir = useTextDir();
    /** Null until read: an empty grid would claim nobody may do anything. */
    const [granted, setGranted] = useState<RolePermission[] | null>(null);

    const [failed, setFailed] = useState(false);

    const load = useCallback(async () => {
        const { data, error } = await supabase.from("role_permissions").select("role, permission");
        if (error) {
            console.error("Error fetching permissions:", error);
            // Nothing on screen may stay: after a refused tick it no longer matches what is saved.
            setGranted(null);
            setFailed(true);
            return;
        }
        setFailed(false);
        setGranted((data as RolePermission[] | null) ?? []);
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const has = (role: string, permission: string) => granted?.some((p) => p.role === role && p.permission === permission) ?? false;

    const toggle = async (role: string, permission: string, checked: boolean) => {
        // The tick moves at once; a refusal reads the real state back.
        setGranted((prev) =>
            checked ? [...(prev ?? []), { role, permission }] : (prev ?? []).filter((p) => !(p.role === role && p.permission === permission)),
        );
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const { success, error } = await toggleRolePermissionAction(role, permission, checked, session?.access_token ?? "");
            if (!success) {
                toast.error(error || t("team.err.rolePermission"));
                void load();
            }
        } catch (err) {
            console.error("Error toggling permission:", err);
            toast.error(t("team.err.server"));
            void load();
        }
    };

    return (
        <SummaryCard title={t("team.matrix.title")} sub={t("team.matrix.sub")} textDir={dir} testId="role-permissions">
            {failed ? (
                <div role="alert" className="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted">
                    <bdi>{t("common.loadFailedTitle")}</bdi>
                    <button
                        type="button"
                        onClick={() => { setFailed(false); void load(); }}
                        className="rounded-full border border-[var(--card-border)] px-4 py-2 text-[13px] font-medium text-foreground transition-colors hover:border-stone-400"
                    >
                        {t("app.error.retry")}
                    </button>
                </div>
            ) : granted === null ? (
                <div className="flex justify-center py-10"><Loader2 className="size-6 animate-spin text-muted" /></div>
            ) : (
                <table className="w-full text-sm">
                    <thead>
                        <tr className="text-[12.5px] text-muted">
                            <th className="pb-2 text-left font-medium">{t("team.matrix.action")}</th>
                            {TENANT_ROLES.map((role) => (
                                <th key={role} className="w-28 pb-2 text-center font-medium max-lg:w-20">{t(`team.role.${role}`)}</th>
                            ))}
                        </tr>
                    </thead>
                    {PERMISSION_CATEGORIES.map((section) => (
                        <tbody key={section.id} className="divide-y divide-[var(--card-border)]">
                            <tr>
                                <th colSpan={TENANT_ROLES.length + 1} scope="colgroup" className="pb-1.5 pt-5 text-left text-[12.5px] font-semibold text-foreground">
                                    {t(`team.permCat.${section.id}`)}
                                </th>
                            </tr>
                            {section.items.map((item) => (
                                <tr key={item.key}>
                                    <td className="py-2.5 pe-4 text-[13.5px] text-foreground"><bdi>{t(`team.perm.${item.key}`)}</bdi></td>
                                    {TENANT_ROLES.map((role) => (
                                        <td key={role} className="py-2.5 text-center">
                                            {role === "admin" ? (
                                                <Check className="mx-auto size-4 text-emerald-600 dark:text-emerald-400" aria-label={t("team.edit.granted")} />
                                            ) : (
                                                <input
                                                    type="checkbox"
                                                    aria-label={`${t(`team.perm.${item.key}`)}, ${t(`team.role.${role}`)}`}
                                                    checked={has(role, item.key)}
                                                    onChange={(e) => void toggle(role, item.key, e.target.checked)}
                                                    className="mx-auto block size-[18px] cursor-pointer accent-emerald-600"
                                                />
                                            )}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    ))}
                </table>
            )}
        </SummaryCard>
    );
}
