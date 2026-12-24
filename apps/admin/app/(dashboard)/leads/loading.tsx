import { SkeletonRows } from "@/components/shared/kit";

export default function LeadsLoading() {
  return (
    <div className="space-y-5 p-5 sm:p-6">
      <h1 className="text-[26px] font-bold tracking-tight text-foreground">Leads</h1>
      <SkeletonRows count={1} row="h-24" />
      <SkeletonRows count={8} />
    </div>
  );
}
