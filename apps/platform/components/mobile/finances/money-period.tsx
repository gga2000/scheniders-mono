"use client";

import { CalendarDays, Lock } from "lucide-react";
import { useState } from "react";
import { PhonePills } from "@/components/mobile/shell/phone-pills";
import { PhoneSheet } from "@/components/mobile/shell/phone-sheet";
import type { useFinancePeriod } from "@/hooks/use-finance-period";
import { useLanguage } from "@/hooks/use-language";
import { presetRange, type PresetKey } from "@/lib/finance/period";
import { baghdadDayKey } from "@/lib/order-window";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { cn } from "@/lib/utils";
import { useLedgerDate } from "@/components/finances/summary/expenses/use-ledger-date";

const PRESETS = ["today", "yesterday", "last7", "last30", "mtd", "ytd"] as const satisfies readonly PresetKey[];
const COMPARES = ["previous", "yoy", "none"] as const;
const DAY = "h-13 w-full min-w-0 rounded-[18px] bg-foreground/[0.06] px-3 text-[16px] font-bold tabular-nums text-foreground outline-none";

interface MoneyPeriodProps extends Pick<ReturnType<typeof useFinancePeriod>, "period" | "applyPreset" | "setCustom" | "setCompareMode"> {
    /** The first day the shop's plan opens; earlier ones carry the lock. */
    oldestDay?: string;
}

/** Whose days the money is of: the usual ones a tap away, any others in a sheet, with what they are compared to. */
export function MoneyPeriod({ period, applyPreset, setCustom, setCompareMode, oldestDay }: MoneyPeriodProps) {
    const { t } = useLanguage();
    const dayName = useLedgerDate();
    const upgrade = useUpgradeStore((state) => state.show);
    const [open, setOpen] = useState(false);
    const from = baghdadDayKey(period.start);
    const to = baghdadDayKey(period.end);
    const [draft, setDraft] = useState({ from, to });
    const [wrong, setWrong] = useState<string | null>(null);
    const today = baghdadDayKey();
    const custom = period.preset === "custom";

    const openDays = () => { setDraft({ from, to }); setWrong(null); setOpen(true); };
    const locked = (day: string) => Boolean(oldestDay) && day < (oldestDay ?? "");
    const apply = () => {
        if (!draft.from || !draft.to) return setWrong(t("finances.period.errInvalid"));
        if (draft.from > draft.to) return setWrong(t("finances.period.errOrder"));
        if (draft.to > today) return setWrong(t("finances.period.errFuture"));
        setOpen(false);
        if (locked(draft.from)) upgrade("finance.profit");
        else setCustom(new Date(draft.from), new Date(draft.to));
    };

    return (
        <>
            <PhonePills
                className="-mx-4"
                data-testid="phone-money-period"
                pills={[
                    ...PRESETS.map((preset) => {
                        const shut = locked(baghdadDayKey(presetRange(preset).start));
                        return {
                            id: preset,
                            label: t(`finances.period.${preset}`),
                            icon: shut ? <Lock className="h-4 w-4" /> : undefined,
                            count: null,
                            on: period.preset === preset,
                            pick: () => (shut ? upgrade("finance.profit") : applyPreset(preset)),
                        };
                    }),
                    {
                        id: "custom",
                        label: custom ? (from === to ? dayName(from) : `${dayName(from)} – ${dayName(to)}`) : t("phone.money.otherDays"),
                        icon: <CalendarDays className="h-4 w-4" />,
                        count: null,
                        on: custom,
                        pick: openDays,
                    },
                ]}
            />
            <PhoneSheet
                open={open}
                onClose={() => setOpen(false)}
                title={t("phone.money.otherDays")}
                data-testid="phone-money-days"
                footer={(
                    <div className="px-4 pt-2" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
                        <button type="button" onClick={apply} className="min-h-[58px] w-full rounded-[22px] bg-foreground text-[18px] font-extrabold text-background active:scale-[0.99]">{t("phone.money.showDays")}</button>
                    </div>
                )}
            >
                <div className="grid grid-cols-2 gap-3">
                    {(["from", "to"] as const).map((side) => (
                        <label key={side} className="min-w-0 space-y-1.5">
                            <span className="block px-1 text-[15px] font-bold text-foreground">{t(`phone.money.${side}`)}</span>
                            <input type="date" value={draft[side]} max={today} onChange={(event) => { setWrong(null); setDraft({ ...draft, [side]: event.target.value }); }} className={DAY} />
                        </label>
                    ))}
                </div>
                {wrong && <p role="alert" className="mt-2 px-1 text-[15px] font-bold text-red-700 dark:text-red-300">{wrong}</p>}
                <fieldset className="mt-6">
                    <legend className="px-1 pb-2 text-[15px] font-bold text-foreground">{t("finances.period.compare")}</legend>
                    <div className="space-y-2">
                        {COMPARES.map((mode) => {
                            const on = period.compareMode === mode;
                            const shut = Boolean(oldestDay) && mode !== "none";
                            return (
                                <button
                                    key={mode}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() => { if (shut) { setOpen(false); upgrade("finance.profit"); } else setCompareMode(mode); }}
                                    className={cn("flex min-h-[52px] w-full items-center justify-between rounded-[18px] px-4 text-start text-[16px] font-bold", on ? "bg-foreground text-background" : "bg-foreground/[0.06] text-foreground")}
                                >
                                    {t(`finances.period.compare.${mode}`)}
                                    {shut && <Lock className="h-4 w-4" aria-hidden="true" />}
                                </button>
                            );
                        })}
                    </div>
                </fieldset>
            </PhoneSheet>
        </>
    );
}
