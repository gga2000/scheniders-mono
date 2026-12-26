"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { DoorOpen, History, UserPlus, Users, type LucideIcon } from "lucide-react";
import { StepUpDialog } from "@/components/auth/step-up-dialog";
import { useAuth } from "@/components/auth/auth-provider";
import { StripCell } from "@/components/finances/summary/strip-cell";
import { TabStrip } from "@/components/finances/summary/tab-strip";
import { PlanGate } from "@/components/plans/plan-gate";
import { PageSettings } from "@/components/settings/pages-settings";
import { SupportVisitsSettings } from "@/components/settings/support-visits-settings";
import { NumberTicker } from "@/components/ui/number-ticker";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { activityLogger, type ActivityLogEntry } from "@/lib/activity-logger";
import { isAdminRole } from "@/lib/permissions";
import { resolveSettingsSection, settingsHref } from "@/lib/settings-sections";
import { supabase } from "@/lib/supabase";
import { teamRangeStart } from "@/lib/team-time-window";
import { cn } from "@/lib/utils";
import { ActivityPanel } from "./team/activity-panel";
import { AddMemberDialog } from "./team/add-member-dialog";
import { EditUserModal } from "./team/edit-user-modal";
import { InviteUserModal } from "./team/invite-user-modal";
import { MembersPanel } from "./team/members-panel";
import { RolePermissions } from "./team/role-permissions";
import { isUserOnline, type UserProfile } from "./team/team-shared";
import { useTeamMembers } from "./team/use-team-members";

const TABS = ["members", "access", "activity"] as const;
type TeamTab = (typeof TABS)[number];

const TAB_ICONS: Record<TeamTab, LucideIcon> = { members: Users, access: DoorOpen, activity: History };

/** The tab that holds each `data-setting` block, so a search result or an old link opens the right one. */
const FOCUS_TAB: Readonly<Record<string, TeamTab>> = {
    "team-members": "members",
    "page-access": "access",
    "support-activity": "activity",
};

const FEED_ROWS = 30;

/** Everything about who works in the shop: the members, what each role opens, and what was done here. */
export function TeamAccessSettings() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { role, tenantId } = useAuth();
    const isAdmin = isAdminRole(role);
    const team = useTeamMembers();
    const { members } = team;

    // The address holds the open tab, so a refresh or the back button returns to it.
    const params = useSearchParams();
    const asked = params.get("tab");
    const focus = params.get("focus") ?? resolveSettingsSection(params.get("section")).focus;
    const tab = TABS.find((id) => id === asked) ?? FOCUS_TAB[focus ?? ""] ?? "members";
    const openTab = (id: TeamTab) => window.history.replaceState(null, "", settingsHref("team", null, { tab: id }));

    const [open, setOpen] = useState<"add" | "login" | null>(null);
    const [editing, setEditing] = useState<UserProfile | null>(null);
    const [pendingInvites, setPendingInvites] = useState(0);
    const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
    const [loadingLogs, setLoadingLogs] = useState(true);
    /** Null until read: a 0 would claim a quiet day. */
    const [actionsToday, setActionsToday] = useState<number | null>(null);

    const loadLogs = useCallback(async () => {
        if (!isAdmin || !tenantId) return;
        setLoadingLogs(true);
        try {
            const [feed, today] = await Promise.all([
                activityLogger.getActivityLogs({ tenantId, limit: FEED_ROWS }),
                // Count every action since the start of the Baghdad day, not
                // just the ones that fit in the feed.
                activityLogger.getActivityLogs({ tenantId, limit: 1, dateFrom: teamRangeStart("today") ?? undefined }),
            ]);
            if (feed.error || today.error) throw new Error(feed.error ?? today.error);
            setLogs(feed.data);
            setActionsToday(today.count);
        } catch (err) {
            console.error("Error fetching global logs:", err);
            toast.error(t("team.err.feed"));
        } finally {
            setLoadingLogs(false);
        }
    }, [isAdmin, tenantId, t]);

    const loadInvites = useCallback(async () => {
        if (!isAdmin || !tenantId) return;
        const { count, error } = await supabase
            .from("team_invites")
            .select("id", { count: "exact", head: true })
            .eq("tenant_id", tenantId)
            .eq("status", "pending");
        if (error) console.error("Error counting invites:", error);
        else setPendingInvites(count ?? 0);
    }, [isAdmin, tenantId]);

    useEffect(() => { void loadLogs(); }, [loadLogs]);
    useEffect(() => { void loadInvites(); }, [loadInvites]);

    const online = members.filter((m) => isUserOnline(m.last_login_at)).length;
    const paused = members.filter((m) => !m.is_active).length;
    // Every shop has its owner, so an empty list means it was not read (yet): a dash, not "0 members".
    const count = (n: number) => (members.length === 0 ? "—" : <NumberTicker value={n} />);

    const addButton = (
        <button
            type="button"
            data-guide="team-invite"
            onClick={() => setOpen(isAdmin ? "add" : "login")}
            className="flex items-center gap-2 whitespace-nowrap rounded-full bg-white px-4 py-2.5 text-[13.5px] font-semibold text-stone-900 transition-colors hover:bg-stone-200"
        >
            <UserPlus className="size-4" aria-hidden="true" />
            {t("team.addMember")}
        </button>
    );

    return (
        <div className="bidi-text space-y-5">
            <TabStrip
                name={t("team.settings.title")}
                label={t("team.stat.total")}
                hint={t("team.settings.subtitle")}
                figure={count(members.length)}
                cells={isAdmin ? 3 : 2}
                action={addButton}
                testId="team-strip"
            >
                <StripCell order={0} testId="online" label={t("team.stat.online")} hint={t("team.stat.onlineHint")} value={count(online)} />
                <StripCell order={1} testId="paused" label={t("team.stat.paused")} hint={t("team.stat.pausedHint")} value={count(paused)} />
                {/* Only an admin may read the log, so nobody else is shown a count of it. */}
                {isAdmin && <StripCell order={2} testId="actions" label={t("team.stat.actions")} hint={t("team.stat.actionsHint")} value={actionsToday === null ? "—" : <NumberTicker value={actionsToday} />} />}
            </TabStrip>

            <div role="tablist" aria-label={t("team.settings.title")} className="flex flex-wrap items-center gap-1.5">
                {TABS.map((id) => {
                    const Icon = TAB_ICONS[id];
                    const selected = id === tab;
                    return (
                        <button
                            key={id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => openTab(id)}
                            className={cn(
                                "flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-[13.5px] font-medium transition-colors",
                                selected
                                    ? "border-transparent bg-stone-900 text-stone-50 dark:bg-[#dcfb3a] dark:text-stone-900 max-md:dark:bg-white"
                                    : "border-[var(--card-border)] bg-[var(--card-bg)] text-muted hover:border-stone-400 hover:text-foreground",
                            )}
                        >
                            <Icon className="size-4" aria-hidden="true" />
                            <bdi dir={dir}>{t(`team.tab.${id}`)}</bdi>
                        </button>
                    );
                })}
            </div>

            {tab === "members" && (
                <div data-setting="team-members">
                    <MembersPanel
                        members={members}
                        loading={team.loading}
                        pendingInvites={pendingInvites}
                        onOpenInvites={() => setOpen("add")}
                        onToggle={(m) => void team.toggleActive(m.id, m.is_active)}
                        onManage={setEditing}
                    />
                </div>
            )}

            {tab === "access" && (
                <div className="space-y-5">
                    <div data-setting="page-access">
                        {/* Which page each role opens is a Team tool (team.roles); Start is the owner alone. */}
                        <PlanGate feature="team.roles" variant="row">
                            <PageSettings />
                        </PlanGate>
                    </div>
                    <RolePermissions />
                </div>
            )}

            {tab === "activity" && (
                <div className="space-y-5">
                    {isAdmin && <ActivityPanel logs={logs} loading={loadingLogs} members={members} onRefresh={() => void loadLogs()} />}
                    <div data-setting="support-activity">
                        <SupportVisitsSettings />
                    </div>
                </div>
            )}

            {open === "add" && (
                <AddMemberDialog
                    memberCount={members.length}
                    onClose={() => {
                        setOpen(null);
                        void loadInvites();
                    }}
                    onMembersChanged={() => void team.reload()}
                    onCreateLogin={() => setOpen("login")}
                />
            )}
            <AnimatePresence>
                {open === "login" && (
                    <InviteUserModal
                        onClose={() => setOpen(null)}
                        onUserCreated={() => {
                            setOpen(null);
                            void team.reload();
                            void loadLogs();
                        }}
                    />
                )}
            </AnimatePresence>
            <AnimatePresence>
                {editing && (
                    <EditUserModal
                        user={editing}
                        onClose={() => setEditing(null)}
                        onUpdate={() => {
                            void team.reload();
                            void loadLogs();
                        }}
                    />
                )}
            </AnimatePresence>
            {team.pausingAdmin && (
                <StepUpDialog
                    purpose="adminRevoke"
                    onClose={() => team.setPausingAdmin(null)}
                    onProven={(token) => {
                        const id = team.pausingAdmin;
                        team.setPausingAdmin(null);
                        if (id) void team.toggleActive(id, true, token);
                    }}
                />
            )}
        </div>
    );
}
