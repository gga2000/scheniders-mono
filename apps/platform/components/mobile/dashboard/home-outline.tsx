"use client";

import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { PhoneLine, phoneRow } from "@/components/mobile/shell/phone-line";
import { WorkLine } from "@/components/mobile/shell/work-line";
import { FinancialValue } from "@/components/ui/financial-value";
import { useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { AllClear, NEED_LINE, NeedsField, TodayTiles, WeekField } from "./home-parts";

/** How the phone's Home stacks its parts. */
export const HOME_STACK = cn(balooArabic.variable, balooDigits.variable, "space-y-3 px-4 pb-6 pt-1");
export const SALES_NUMBER = "block text-[24px] font-extrabold leading-tight text-foreground tabular-nums";

const GREY = "animate-pulse rounded-[32px] bg-[var(--card-bg)]";

/**
 * The phone's Home before its numbers: grey parts at their size, each turning
 * into the page's own part once the first text is in (lib/boot/first-phone.ts).
 */
export function HomeOutline() {
    return (
        <div dir={useTextDir()} aria-busy="true" data-testid="phone-home-loading" className={HOME_STACK}>
            <div {...phoneRow("needs")} className="group/needs">
                <div className={cn(GREY, "h-[264px] group-data-filled/needs:hidden")} />
                <div className="hidden group-data-[filled=work]/needs:block">
                    <NeedsField waiting={<PhoneLine field="waiting" />}>
                        {[0, 1, 2, 3].map((index) => (
                            <li key={index} {...phoneRow(`need-${index}`)} className="not-data-filled:hidden">
                                {/* A plain link: it opens the orders before the page itself is awake. */}
                                <a data-line="href" data-into="href" suppressHydrationWarning className={NEED_LINE}>
                                    <WorkLine count={<PhoneLine field="count" />} label={<PhoneLine field="label" />} action={<PhoneLine field="action" />} gold={index === 0} />
                                </a>
                            </li>
                        ))}
                    </NeedsField>
                </div>
                <div className="hidden group-data-[filled=clear]/needs:block"><AllClear /></div>
            </div>
            <div {...phoneRow("today")}>
                <TodayTiles
                    orders={<PhoneLine field="orders" bar="empty:before:w-12" />}
                    yesterday={<PhoneLine field="yesterday" />}
                    // Money opens hidden, so there is no sum to wait for.
                    sales={<FinancialValue amount={null} className={SALES_NUMBER} iconSize={18} />}
                />
            </div>
            <div {...phoneRow("week")} className="group/week data-[filled=none]:hidden">
                <div className={cn(GREY, "h-[230px] group-data-filled/week:hidden")} />
                <div className="hidden group-data-filled/week:block"><WeekField /></div>
            </div>
        </div>
    );
}
