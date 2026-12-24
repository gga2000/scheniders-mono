import { PageHead } from "@/components/shared/kit";
import { WeeklySkeleton } from "./weekly-skeleton";

export default function WeeklyNumbersLoading() {
  return (
    <div className="p-4 md:p-6 space-y-5">
      <PageHead title="Weekly numbers" />
      <WeeklySkeleton />
    </div>
  );
}
