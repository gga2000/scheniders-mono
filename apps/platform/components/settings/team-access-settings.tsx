"use client";

import { TeamSettings } from "@/components/settings/team-settings";
import { PageSettings } from "@/components/settings/pages-settings";
import { SupportVisitsSettings } from "@/components/settings/support-visits-settings";
import { PlanGate } from "@/components/plans/plan-gate";

/** Everything about who works in the shop: members and roles, which page each role opens, and what our support team did here. */
export function TeamAccessSettings() {
    return (
        <div className="space-y-10">
            <div data-setting="team-members">
                <TeamSettings />
            </div>
            <div data-setting="page-access" className="border-t border-(--card-border) pt-8">
                {/* Which page each role opens is a Team tool (team.roles); Start is the owner alone. */}
                <PlanGate feature="team.roles" variant="row">
                    <PageSettings />
                </PlanGate>
            </div>
            <div data-setting="support-activity" className="border-t border-(--card-border) pt-8">
                <SupportVisitsSettings />
            </div>
        </div>
    );
}
