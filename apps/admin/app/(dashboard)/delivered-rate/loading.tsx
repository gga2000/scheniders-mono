import { PageHead, SkeletonRows } from "@/components/shared/kit";

export default function DeliveredRateLoading() {
  return (
    <div className="p-4 md:p-6 space-y-5">
      <PageHead title="Delivered rate" note="Each shop against the median." />
      <SkeletonRows count={1} row="h-[82px]" />
      <SkeletonRows count={8} row="h-[52px]" />
    </div>
  );
}
