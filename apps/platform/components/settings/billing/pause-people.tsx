"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Mail, UserRound } from "lucide-react";
import { z } from "zod";
import { planName } from "@scheniders/shared/plans";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { authedFetch } from "@/lib/authed-fetch";
import { StepUpDialog } from "@/components/auth/step-up-dialog";
import { setMemberActive } from "@/lib/team-admin-client";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

/** Someone who holds a seat and can be let go of for the smaller plan: a person (paused) or an invite (cancelled). */
interface SeatHolder {
    kind: "member" | "invite";
    id: string;
    name: string;
    detail: string;
}

const ProfileSchema = z.object({
    id: z.string(),
    display_name: z.string().nullable(),
    email: z.string().nullable(),
    is_active: z.boolean().nullable(),
});
const MemberSchema = z.object({ user_id: z.string(), user_profiles: z.union([ProfileSchema, z.array(ProfileSchema), z.null()]) });
const InviteSchema = z.object({ id: z.string(), email: z.string().nullable(), phone: z.string().nullable(), display_name: z.string().nullable() });

export const seatHoldersKey = (tenantId: string | null) => ["plan-seat-holders", tenantId] as const;

/**
 * The people who hold a seat, except the one changing the plan: everyone on
 * the team who can sign in, and the invites still waiting. A paused person
 * holds none (team_seats_used) and is not listed.
 */
function useSeatHolders() {
    const { tenantId, user } = useAuth();
    return useQuery({
        queryKey: seatHoldersKey(tenantId),
        enabled: !!tenantId,
        queryFn: async (): Promise<SeatHolder[]> => {
            const [members, invites] = await Promise.all([
                supabase
                    .from("tenant_members")
                    .select("user_id, user_profiles!tenant_members_user_id_fkey(id, display_name, email, is_active)")
                    .eq("tenant_id", tenantId ?? "")
                    .eq("status", "active"),
                supabase
                    .from("team_invites")
                    .select("id, email, phone, display_name")
                    .eq("tenant_id", tenantId ?? "")
                    .eq("status", "pending")
                    .gt("expires_at", new Date().toISOString()),
            ]);
            if (members.error) throw members.error;
            if (invites.error) throw invites.error;
            const people = z.array(MemberSchema).parse(members.data ?? []).flatMap((row): SeatHolder[] => {
                const profile = Array.isArray(row.user_profiles) ? row.user_profiles[0] : row.user_profiles;
                if (!profile || row.user_id === user?.id || profile.is_active === false) return [];
                return [{ kind: "member", id: row.user_id, name: profile.display_name || profile.email || "", detail: profile.email ?? "" }];
            });
            const waiting = z.array(InviteSchema).parse(invites.data ?? []).map((invite): SeatHolder => ({
                kind: "invite",
                id: invite.id,
                name: invite.display_name || invite.email || invite.phone || "",
                detail: invite.email || invite.phone || "",
            }));
            return [...people, ...waiting];
        },
    });
}

/**
 * The way to a plan with fewer seats (plans phase 2, round 5): instead of
 * "remove members first", the plan dialog lists who holds a seat and the
 * shop picks who stops. A person is paused (/api/team/member-active:
 * the account and everything they did stay, they cannot sign in until
 * brought back from the Team page); an invite still waiting is cancelled.
 * Then the plan's quote is asked again.
 */
export function PausePeople({
    plan,
    seatLimit,
    needed,
    onDone,
}: {
    plan: string;
    seatLimit: number;
    /** How many seats must be let go of for the plan. */
    needed: number;
    onDone: () => void;
}) {
    const { t, language } = useLanguage();
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    const holders = useSeatHolders();
    const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    /** The admin being paused, while the owner confirms it is them. */
    const [confirming, setConfirming] = useState<string | null>(null);
    const name = planName(plan, language);
    const left = needed - picked.size;

    const toggle = (id: string) =>
        setPicked((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    /**
     * One at a time: pausing an admin asks to confirm it is you, and each
     * confirmation is good for that one person. The rest wait for it.
     */
    const pause = async (proof?: { id: string; token: string }) => {
        const chosen = (holders.data ?? []).filter((holder) => picked.has(holder.id));
        const waiting = new Set(picked);
        let anyFailed = proof ? failed : false;
        setBusy(true);
        setFailed(false);
        for (const holder of chosen) {
            let done = false;
            if (holder.kind === "member") {
                const token = proof?.id === holder.id ? proof.token : undefined;
                const change = tenantId ? await setMemberActive(tenantId, holder.id, false, token) : null;
                if (change && !change.ok && change.reason === "step_up") {
                    setPicked(waiting);
                    setFailed(anyFailed);
                    setBusy(false);
                    setConfirming(holder.id);
                    return;
                }
                done = change?.ok ?? false;
            } else {
                done = (await authedFetch(`/api/team/invite?id=${holder.id}`, { method: "DELETE" })).ok;
            }
            waiting.delete(holder.id);
            if (!done) anyFailed = true;
        }
        setBusy(false);
        setPicked(new Set());
        void queryClient.invalidateQueries({ queryKey: seatHoldersKey(tenantId) });
        void queryClient.invalidateQueries({ queryKey: ["team-seats", tenantId] });
        if (anyFailed) setFailed(true);
        onDone();
    };

    if (holders.isLoading) {
        return (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                {t("plans.dialog.loading")}
            </p>
        );
    }

    const list = holders.data ?? [];
    return (
        <div className="space-y-3" data-testid="pause-people">
            {confirming && (
                <StepUpDialog
                    purpose="adminRevoke"
                    onClose={() => setConfirming(null)}
                    onProven={(token) => {
                        setConfirming(null);
                        void pause({ id: confirming, token });
                    }}
                />
            )}
            <p className="text-xs leading-relaxed text-muted-foreground"><bdi>{t("plans.pause.body", { plan: name, count: seatLimit })}</bdi></p>
            {list.length < needed ? (
                <p className="text-xs text-muted-foreground"><bdi>{t("plans.pause.notEnough")}</bdi></p>
            ) : (
                <ul className="max-h-56 space-y-1.5 overflow-y-auto">
                    {list.map((holder) => {
                        const on = picked.has(holder.id);
                        return (
                            <li key={holder.id}>
                                <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={on}
                                    onClick={() => toggle(holder.id)}
                                    disabled={busy || (!on && left <= 0)}
                                    className={cn(
                                        "flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors disabled:opacity-50",
                                        on ? "border-foreground bg-muted/40" : "border-(--card-border) hover:bg-muted/30",
                                    )}
                                >
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                                        {holder.kind === "invite" ? <Mail className="h-4 w-4" /> : <UserRound className="h-4 w-4" />}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span dir="auto" className="block truncate text-sm font-semibold text-foreground">{holder.name}</span>
                                        <span dir="auto" className="block truncate text-xs text-muted-foreground">
                                            {holder.kind === "invite" ? t("plans.pause.invite") : holder.detail}
                                        </span>
                                    </span>
                                    <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-md border", on ? "border-foreground bg-foreground text-background" : "border-(--card-border)")}>
                                        {on && <Check className="h-3.5 w-3.5" />}
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
            {failed && <p className="text-xs text-rose-600" role="alert"><bdi>{t("plans.pause.failed")}</bdi></p>}
            {list.length >= needed && (
                <button
                    type="button"
                    onClick={() => void pause()}
                    disabled={busy || left > 0}
                    data-testid="pause-people-confirm"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-foreground py-2.5 text-sm font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                    <bdi>{left > 0 ? t("plans.pause.pick", { count: left }) : t("plans.pause.confirm")}</bdi>
                </button>
            )}
        </div>
    );
}
