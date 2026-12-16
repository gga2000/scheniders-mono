"use client";

import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { useMerchantsLang } from "@/lib/console-lang";

/** The Trials skeleton, in the language the page opens in (Arabic until a person picks English). */
export default function TrialsLoading() {
  const [lang] = useMerchantsLang();
  const ar = lang === "ar";
  const labels = ar
    ? ["متاجر بالتجربة، هسه", "تخلص خلال 3 أيام أو أقل", "التجربة خلصت، وبعد ما دفع"]
    : ["Shops on trial, now", "Ending in 3 days or less", "Trial ended, not paid yet"];
  return (
    <div lang={lang} className="p-4 md:p-6 space-y-6">
      <div className="space-y-2">
        <div className="h-8 w-44 rounded-lg bg-foreground/5 animate-pulse" />
        <div className="h-4 w-32 rounded bg-foreground/5 animate-pulse" />
      </div>
      <NumberStrip columns={3} label={ar ? "أرقام التجارب" : "Trial numbers"}>
        {labels.map((label) => (
          <NumberCell key={label} label={label} value="..." />
        ))}
      </NumberStrip>
      <div className="pastel-card p-6 space-y-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 py-3 border-b border-[var(--card-border)] last:border-0">
            <div className="space-y-1.5 flex-1">
              <div className="h-4 w-32 rounded bg-foreground/5 animate-pulse" />
              <div className="h-3 w-20 rounded bg-foreground/5 animate-pulse" />
            </div>
            <div className="h-3 w-48 rounded-full bg-foreground/5 animate-pulse" />
            <div className="h-8 w-20 rounded-xl bg-foreground/5 animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}
