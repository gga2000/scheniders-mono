"use client";

import { PageHead, SkeletonRows } from "@/components/shared/kit";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { useMerchantsLang } from "@/lib/console-lang";

/** The skeleton, in the language the page opens in (Arabic until a person picks English). */
export default function HealthLoading() {
  const [lang] = useMerchantsLang();
  const ar = lang === "ar";
  // The two cells with a note keep its line, as the page draws them while it reads.
  const cells = [
    { label: ar ? "متاجر فعّالة، هسه" : "Active shops, now", note: "..." },
    { label: ar ? "الطلبات، آخر 24 ساعة" : "Orders, last 24 hours" },
    { label: ar ? "متاجر بخطر، هسه" : "Shops at risk, now" },
    { label: ar ? "متاجر جديدة، هذا الشهر" : "New shops, this month", note: "..." },
  ];
  return (
    <div lang={lang} className="p-4 md:p-6 space-y-6">
      <PageHead title={ar ? "متاجر بخطر" : "Shops at risk"} />
      <div className="h-12 rounded-2xl bg-foreground/5 animate-pulse" />
      <NumberStrip columns={4} label={ar ? "أرقام صحة المتاجر" : "Shop health numbers"}>
        {cells.map(({ label, note }) => (
          <NumberCell key={label} label={label} value="..." note={note} />
        ))}
      </NumberStrip>
      <SkeletonRows count={5} row="h-[76px]" />
    </div>
  );
}
