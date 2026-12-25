"use client";

import { useState } from "react";
import { ChevronRight, MailPlus, Search } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { AccessRequestsCard } from "../access-requests-card";
import { MemberRow } from "./member-row";
import type { UserProfile } from "./team-shared";

interface MembersPanelProps {
    members: UserProfile[];
    loading: boolean;
    /** Invites sent and not used yet. */
    pendingInvites: number;
    onOpenInvites: () => void;
    onToggle: (member: UserProfile) => void;
    onManage: (member: UserProfile) => void;
}

/** From this many members on, a search box earns its place. */
const SEARCH_FROM = 6;

/** The Members tab: everyone in the shop, and the invites still waiting. */
export function MembersPanel({ members, loading, pendingInvites, onOpenInvites, onToggle, onManage }: MembersPanelProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [query, setQuery] = useState("");
    const needle = query.trim().toLowerCase();
    const shown = members.filter((m) => (m.display_name ?? "").toLowerCase().includes(needle) || m.email.toLowerCase().includes(needle));

    return (
        <div className="space-y-4">
            <AccessRequestsCard />
            <section className="overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]">
                {members.length >= SEARCH_FROM && (
                    <div className="relative border-b border-[var(--card-border)]">
                        <Search className="absolute left-6 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder={t("team.search")}
                            aria-label={t("team.search")}
                            className="h-12 w-full bg-transparent pl-12 pr-6 text-sm text-foreground outline-none placeholder:text-muted-foreground"
                        />
                    </div>
                )}
                {pendingInvites > 0 && (
                    <button
                        type="button"
                        onClick={onOpenInvites}
                        className="flex w-full items-center gap-3 border-b border-[var(--card-border)] bg-amber-500/10 px-5 py-3 text-left text-[13.5px] font-medium text-amber-900 transition-colors hover:bg-amber-500/15 lg:px-6 dark:text-amber-200"
                    >
                        <MailPlus className="size-4 shrink-0" aria-hidden="true" />
                        <bdi className="flex-1" dir={dir}>{t("team.invitesWaiting", { count: pendingInvites })}</bdi>
                        <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
                    </button>
                )}
                {loading && members.length === 0 ? (
                    <ul className="divide-y divide-[var(--card-border)]" aria-hidden="true">
                        {[0, 1, 2].map((i) => (
                            <li key={i} className="flex items-center gap-3 px-6 py-3.5">
                                <span className="size-11 animate-pulse rounded-full bg-[var(--card-bg-hover)]" />
                                <span className="h-4 w-48 animate-pulse rounded bg-[var(--card-bg-hover)]" />
                            </li>
                        ))}
                    </ul>
                ) : shown.length === 0 ? (
                    <p className="px-6 py-10 text-center text-sm text-muted"><bdi>{t(members.length === 0 ? "team.empty.none" : "team.empty.search")}</bdi></p>
                ) : (
                    <ul className="@container/members divide-y divide-[var(--card-border)]">
                        {shown.map((member) => (
                            <MemberRow key={member.id} member={member} onToggle={() => onToggle(member)} onManage={() => onManage(member)} />
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}
