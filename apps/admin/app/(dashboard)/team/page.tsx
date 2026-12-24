"use client";

import { useState } from "react";
import { useAdminTeam } from "@/hooks/use-admin-team";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { TeamLeaderboard } from "@/components/team/team-leaderboard";
import { TeamCommissionDashboard } from "@/components/team/team-commission-dashboard";
import { TeamAchievementWall } from "@/components/team/team-achievement-wall";
import { AddEmployeeDialog } from "@/components/team/add-employee-dialog";
import { TeamTabs } from "@/components/team/team-tabs";
import { WhoCanDoWhat } from "@/components/team/who-can-do-what";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { PageHead, SkeletonRows } from "@/components/shared/kit";
import { UserPlus } from "lucide-react";

const tabs = ["Leaderboard", "Commissions", "Achievements", "Who can do what"] as const;
type Tab = (typeof tabs)[number];

export default function TeamPage() {
  const pageRead = useAdminTeam();
  const { data: employees, isLoading, isError, error, refetch, isFetching } = pageRead;
  const { role } = useAdminAuth();
  const [activeTab, setActiveTab] = useState<Tab>("Leaderboard");
  const [addOpen, setAddOpen] = useState(false);

  const team = employees ?? [];

  return (
    <div className="p-4 md:p-6 space-y-5">
      <PageHead title="Team" note={employees && `${team.length} employee${team.length !== 1 ? "s" : ""}`}>
        {role === "super_admin" && (
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="flex shrink-0 items-center gap-2 rounded-xl bg-[#1E1E1E] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2D2D2D] dark:bg-white dark:text-[#1E1E1E] dark:hover:bg-white/90"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Add employee
          </button>
        )}
      </PageHead>
      <StaleLine read={pageRead} what="the team" kept="list" />

      <TeamTabs tabs={tabs} active={activeTab} onPick={setActiveTab} />

      {/* The rights table has its own read; the other tabs show the team's. */}
      {activeTab === "Who can do what" ? (
        <WhoCanDoWhat />
      ) : isLoading ? (
        <SkeletonRows />
      ) : isError && !employees ? (
        <LoadError what="the team" shows="list" error={error} onRetry={() => refetch()} retrying={isFetching} />
      ) : activeTab === "Leaderboard" ? (
        <TeamLeaderboard employees={team} />
      ) : activeTab === "Commissions" ? (
        <TeamCommissionDashboard employees={team} />
      ) : (
        <TeamAchievementWall employees={team} />
      )}

      <AddEmployeeDialog isOpen={addOpen} onClose={() => setAddOpen(false)} />
    </div>
  );
}
