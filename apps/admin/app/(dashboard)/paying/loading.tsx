import { PageHead, SkeletonRows } from "@/components/shared/kit";

export default function PayingShopsLoading() {
  return (
    <div className="p-4 md:p-6 space-y-5">
      <PageHead title="Paying shops" note="Shops whose paid month covers today, not the free trial." />
      <SkeletonRows count={1} row="h-[108px]" />
      <SkeletonRows count={1} row="h-[214px]" />
      <SkeletonRows count={8} row="h-[46px]" />
    </div>
  );
}
