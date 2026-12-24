import { DashboardGoalLine } from "@/components/dashboard/goal-line";
import { NeedsYouRow } from "@/components/dashboard/needs-you-row";

/**
 * The one dark band on top of the Dashboard: what needs staff now, and under
 * a hairline the paying-shops goal. One band and not two, so together they
 * take little more of the first screen than the goal line did alone.
 */
export function DashboardTopBand() {
  return (
    <div className="divide-y divide-white/10 overflow-hidden rounded-[22px] bg-[#1E1E1E]">
      <NeedsYouRow />
      <DashboardGoalLine />
    </div>
  );
}
