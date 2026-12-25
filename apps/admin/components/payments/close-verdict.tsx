"use client";

import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { signedIQD, verdictWords, type CloseGaps } from "@/lib/money-close";

/** The dark side of the closing card: whether the day matches, in one word and one line, over what is left to do. */
export function CloseVerdict({ gaps, early, children }: { gaps: CloseGaps | null; early: boolean; children: ReactNode }) {
  const t = useT();
  const lang = useConsoleLang();
  const matches = gaps !== null && gaps.qi === 0 && gaps.zain === 0;
  const total = gaps ? gaps.qi + gaps.zain : 0;
  return (
    <div className="flex flex-col justify-between gap-4 rounded-2xl bg-[#1E1E1E] p-5 text-white @xl:col-span-2 @4xl:col-span-1" data-testid="close-verdict">
      <div>
        <p className={cn("flex items-center gap-2 text-[22px] font-semibold tabular-nums", !gaps ? "text-white/75" : matches ? "text-emerald-300" : "text-amber-300")}>
          {matches && <Check className="h-5 w-5 shrink-0" strokeWidth={3} aria-hidden />}
          {!gaps
            ? t("Type both figures", "اكتب الرقمين")
            : matches
              ? t("It matches", "مطابق")
              : total === 0
                ? t("The wrong app", "تطبيق غلط")
                : signedIQD(total)}
        </p>
        <p className="name-dir mt-1 text-[13px] text-white/75">
          {gaps
            ? verdictWords(gaps, early, lang)
            : t("Open each app, add up what came in on this day, and type it. Nothing came in: type 0.", "افتح كل تطبيق، اجمع اللي دخل بهذا اليوم، واكتبه. إذا ما دخل شي اكتب 0.")}
        </p>
      </div>
      {children}
    </div>
  );
}
