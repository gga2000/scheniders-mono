"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/hooks/use-language";
import { Link2, Copy, Check } from "lucide-react";
import { authedFetch } from "@/lib/authed-fetch";
import { StepUpDialog } from "@/components/auth/step-up-dialog";
import { asksForStepUp, withStepUpToken } from "@/lib/team-admin-client";

interface Member {
    id: string;
    display_name: string | null;
    email: string;
}

/**
 * Admin card (Flow A): connect an EXISTING member's account to their Google.
 * Generates a single-use link the admin sends to the employee; opening it signs
 * them into their own account and runs the Google link — same account, all data
 * preserved, Google becomes an extra sign-in method.
 */
export function LinkMemberGoogleCard({ inDialog = false }: {
    /** Inside a dialog that already shows the title and the explanation: no frame and no heading of its own. */
    inDialog?: boolean;
}) {
    const { tenantId } = useAuth();
    const { t } = useLanguage();
    const [members, setMembers] = useState<Member[]>([]);
    const [selected, setSelected] = useState("");
    const [claimUrl, setClaimUrl] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [copied, setCopied] = useState(false);
    const [confirming, setConfirming] = useState(false);

    const load = useCallback(async () => {
        if (!tenantId) return;
        const { data: rows } = await supabase
            .from("tenant_members")
            .select("user_id")
            .eq("tenant_id", tenantId)
            .eq("status", "active");
        const ids = (rows ?? []).map((r) => r.user_id);
        if (ids.length === 0) { setMembers([]); return; }
        const { data } = await supabase
            .from("user_profiles")
            .select("id, display_name, email")
            .in("id", ids)
            .order("display_name");
        setMembers((data as Member[]) ?? []);
    }, [tenantId]);

    useEffect(() => { load(); }, [load]);

    const generate = async (stepUpToken?: string) => {
        if (!selected) return;
        setBusy(true);
        setClaimUrl(null);
        try {
            const { data: s } = await supabase.auth.getSession();
            const res = await authedFetch("/api/team/link-google/start", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(s.session?.access_token ? { } : {}),
                },
                body: JSON.stringify(withStepUpToken({ userId: selected }, stepUpToken)),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok && asksForStepUp(json)) setConfirming(true);
            else if (!res.ok) toast.error(t("team.link.failed"), json.error || t("team.invite.tryAgain"));
            else setClaimUrl(json.claimUrl);
        } finally {
            setBusy(false);
        }
    };

    const copy = async () => {
        if (!claimUrl) return;
        await navigator.clipboard.writeText(claimUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };

    return (
        <div className={inDialog ? undefined : "rounded-2xl border border-border bg-(--card-bg) shadow-(--card-shadow) p-6"}>
            {!inDialog && (
                <>
                    <div className="flex items-center gap-2.5 mb-1">
                        <div className="w-8 h-8 rounded-lg bg-[var(--pastel-blue)] flex items-center justify-center">
                            <Link2 className="h-4 w-4 text-blue-700" />
                        </div>
                        <h3 className="text-base font-semibold text-foreground">{t("team.link.title")}</h3>
                    </div>
                    <p className="text-sm text-muted-foreground mb-5">
                        <bdi>{t("team.link.desc")}</bdi>
                    </p>
                </>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
                <select
                    value={selected}
                    onChange={(e) => { setSelected(e.target.value); setClaimUrl(null); }}
                    className="h-10 flex-1 rounded-xl border border-(--card-border) bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-(--pastel-blue) focus:border-transparent"
                >
                    <option value="">{t("team.link.select")}</option>
                    {members.map((m) => (
                        <option key={m.id} value={m.id}>
                            {m.display_name || m.email} {m.display_name ? `· ${m.email}` : ""}
                        </option>
                    ))}
                </select>
                <button
                    onClick={() => void generate()}
                    disabled={busy || !selected}
                    className="h-10 px-5 rounded-xl text-sm font-semibold text-white bg-[var(--button-success)] hover:bg-[var(--button-success-hover)] shadow-sm disabled:bg-stone-200 disabled:text-stone-500 disabled:shadow-none dark:disabled:bg-white/10 dark:disabled:text-stone-400 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                >
                    <bdi>{busy ? t("team.link.generating") : t("team.link.generate")}</bdi>
                </button>
            </div>

            {claimUrl && (
                <div className="mt-4 rounded-xl border border-(--card-border) bg-background p-3">
                    <p className="text-xs text-muted-foreground mb-2">
                        <bdi>{t("team.link.hint")}</bdi>
                    </p>
                    <div className="flex items-center gap-2">
                        <code className="flex-1 text-xs text-foreground bg-(--card-bg) rounded-lg px-3 py-2 truncate">{claimUrl}</code>
                        <button
                            onClick={copy}
                            className="h-9 px-3 rounded-lg border border-(--card-border) bg-background text-sm font-medium text-foreground hover:bg-(--pastel-blue) hover:text-blue-800 transition-colors flex items-center gap-1.5 shrink-0"
                        >
                            {copied ? <><Check className="w-4 h-4" /> {t("team.link.copied")}</> : <><Copy className="w-4 h-4" /> {t("team.link.copy")}</>}
                        </button>
                    </div>
                </div>
            )}
            {confirming && (
                <StepUpDialog
                    purpose="memberGoogleLink"
                    onClose={() => setConfirming(false)}
                    onProven={(token) => {
                        setConfirming(false);
                        void generate(token);
                    }}
                />
            )}
        </div>
    );
}
