import { PageHead, SkeletonRows } from "@/components/shared/kit";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";

export default function BillingLoading() {
  return (
    <div className="p-4 md:p-6 space-y-6">
      <PageHead title="Wallets" note="Every shop's wallet, its top-ups and its charges." />
      <NumberStrip columns={4} label="Wallet numbers">
        {["In wallets, now", "Charged, all time", "Added, all time", "Wallets under their alert amount, now"].map((label) => (
          <NumberCell key={label} label={label} value="..." />
        ))}
      </NumberStrip>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="pastel-card p-4">
          <SkeletonRows count={10} row="h-9" />
        </div>
        <div className="pastel-card p-4">
          <SkeletonRows count={10} row="h-9" />
        </div>
      </div>
    </div>
  );
}
