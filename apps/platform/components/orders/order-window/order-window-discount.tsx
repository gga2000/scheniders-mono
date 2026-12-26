"use client";

import { useState } from "react";
import { PenLine, Tag } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn, formatIQDChange } from "@/lib/utils";
import { DISCOUNT_QUICK_AMOUNTS, NO_DISCOUNT, discountShare, roundOffDiscount, type DiscountRule } from "@/lib/orders/discount-rule";
import { OW_CHIP_BTN, OW_FIELD, OW_ON } from "./ui";
import { FIELD_TONE, SectionTitle } from "./order-window-section";
import { FloorRoomLine } from "./floor-room-line";

type CustomMode = "amount" | "percent" | "final";
const CUSTOM_MODES: readonly CustomMode[] = ["amount", "percent", "final"];

const CHIP = cn(OW_CHIP_BTN, "h-8 rounded-[10px] px-3 text-[12.5px] tabular-nums max-md:h-11 max-md:rounded-[14px] max-md:px-4 max-md:text-[15px]");

const plain = (amount: number) => amount.toLocaleString("en-US");
const isQuickAmount = (amount: number) => DISCOUNT_QUICK_AMOUNTS.some((quick) => quick === amount);
/** A rule the one-press chips cannot show: a percent, or an amount that is not one of theirs. */
const needsBox = (rule: DiscountRule) => rule.kind === "percent" || (rule.kind === "amount" && rule.amount > 0 && !isQuickAmount(rule.amount));

interface OrderWindowDiscountProps {
    /** The products before any discount. */
    subtotal: number;
    delivery: number;
    /** The discount as it stands now. */
    discount: number;
    rule: DiscountRule;
    onRule: (rule: DiscountRule) => void;
    /** What may still come off before «آخر سعر»; null when no product has one (lib/orders/floor-room). */
    floorRoom?: number | null;
}

/**
 * The discount of an order being edited, in one press: none, a round amount,
 * or "round the total". «مبلغ ثاني» opens a box for anything else, typed as
 * dinars off, a percent off, or the final price the customer pays.
 */
export function OrderWindowDiscount({ subtotal, delivery, discount, rule, onRule, floorRoom = null }: OrderWindowDiscountProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [boxOpen, setBoxOpen] = useState(() => needsBox(rule));
    const [mode, setMode] = useState<CustomMode>(rule.kind === "percent" ? "percent" : "amount");
    // What is being typed. The box shows it while it has focus, and the worked-out value otherwise.
    const [draft, setDraft] = useState<string | null>(null);
    // A rule set from outside (the total typed in, a draft opened) that no chip shows opens the box with it.
    const ruleKey = JSON.stringify(rule);
    const [seenRule, setSeenRule] = useState(ruleKey);
    if (seenRule !== ruleKey) {
        setSeenRule(ruleKey);
        if (!boxOpen && needsBox(rule)) {
            setBoxOpen(true);
            setMode(rule.kind === "percent" ? "percent" : "amount");
        }
    }

    const total = subtotal + delivery;
    const roundOff = roundOffDiscount(subtotal, delivery);
    const isRound = !boxOpen && rule.kind === "round";
    const chipAmount = !boxOpen && rule.kind === "amount" ? rule.amount : null;

    const pick = (next: DiscountRule) => {
        setBoxOpen(false);
        setDraft(null);
        onRule(next);
    };

    const openBox = () => {
        setBoxOpen(true);
        setDraft(null);
        // A percent stays a percent; anything else becomes the amount it is now, ready to retype.
        if (rule.kind === "percent") setMode("percent");
        else onRule({ kind: "amount", amount: discount });
    };

    const worked = mode === "amount" ? (discount > 0 ? String(discount) : "")
        : mode === "percent" ? (rule.kind === "percent" ? String(rule.percent) : "")
            : String(Math.max(0, total - discount));

    const type = (text: string) => {
        setDraft(text);
        const typed = Number(text);
        if (text.trim() === "" || !Number.isFinite(typed)) {
            onRule(NO_DISCOUNT);
            return;
        }
        const value = Math.max(0, typed);
        if (mode === "percent") onRule({ kind: "percent", percent: value });
        else onRule({ kind: "amount", amount: mode === "amount" ? value : Math.max(0, total - value) });
    };

    const follows = rule.kind !== "amount";

    return (
        <div className={cn("flex flex-col gap-2.5", FIELD_TONE.discount)} data-order-window-discount="">
            <SectionTitle tone="discount" icon={<Tag />}>{t("orderWindow.items.discount")}</SectionTitle>

            <div className="flex flex-wrap items-center gap-1.5">
                <button type="button" aria-pressed={chipAmount === 0} onClick={() => pick(NO_DISCOUNT)} className={cn(CHIP, chipAmount === 0 && OW_ON)}>
                    {t("orderWindow.discount.none")}
                </button>
                {DISCOUNT_QUICK_AMOUNTS.map((amount) => (
                    <button
                        key={amount}
                        type="button"
                        aria-pressed={chipAmount === amount}
                        disabled={amount > subtotal}
                        onClick={() => pick({ kind: "amount", amount })}
                        className={cn(CHIP, chipAmount === amount && OW_ON)}
                    >
                        {plain(amount)}
                    </button>
                ))}
                {/* Offered only when there is something above the round thousand to take off. */}
                {(rule.kind === "round" || roundOff > 0) && (
                    <button type="button" aria-pressed={isRound} onClick={() => pick({ kind: "round" })} className={cn(CHIP, isRound && OW_ON)}>
                        <bdi dir={dir}>{t("orderWindow.discount.roundTo", { total: plain(total - roundOff) })}</bdi>
                    </button>
                )}
                <button type="button" aria-pressed={boxOpen} onClick={openBox} className={cn(CHIP, boxOpen && OW_ON)}>
                    <PenLine className="h-3.5 w-3.5" />
                    {t("orderWindow.discount.other")}
                </button>
            </div>

            {boxOpen && (
                <div className="flex flex-wrap items-center gap-2">
                    <div role="group" aria-label={t("orderWindow.discount.other")} data-slide-pick="" className="inline-flex h-9 items-center rounded-xl border border-[var(--ow-line)] p-0.5 [--pick-bg:var(--ow-on)] [--pick-radius:10px] max-md:h-[52px] max-md:rounded-[16px]">
                        {CUSTOM_MODES.map((option) => (
                            <button
                                key={option}
                                type="button"
                                aria-pressed={mode === option}
                                onClick={() => { setMode(option); setDraft(null); }}
                                className={cn(
                                    "h-full rounded-[10px] px-3 text-xs font-semibold transition-colors max-md:rounded-[13px] max-md:text-[15px]",
                                    mode === option ? "bg-[var(--ow-on)] text-[var(--ow-on-text)]" : "text-foreground hover:bg-[var(--background)]",
                                )}
                            >
                                {t(`orderWindow.discount.mode.${option}`)}
                            </button>
                        ))}
                    </div>
                    <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        value={draft ?? worked}
                        onChange={(event) => type(event.target.value)}
                        onBlur={() => setDraft(null)}
                        aria-label={t(`orderWindow.discount.mode.${mode}`)}
                        placeholder="0"
                        className={cn(OW_FIELD, "w-32 text-right font-bold tabular-nums max-md:w-36")}
                    />
                    <span className="text-xs text-muted max-md:text-[15px]">{mode === "percent" ? "%" : t("common.iqd")}</span>
                </div>
            )}

            {discount > 0 && (
                <p className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted max-md:text-[14px]" data-discount-result="">
                    <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold tabular-nums text-red-700 max-md:text-[14px] dark:bg-red-400/15 dark:text-red-300">
                        {formatIQDChange(-discount)}
                    </span>
                    <bdi dir={dir}>
                        {rule.kind === "percent"
                            // The typed percent, not the share of the rounded amount: 10% must not read back as 10.4%.
                            ? t("orderWindow.discount.percentRounded", { percent: rule.percent })
                            : t("orderWindow.discount.share", { percent: discountShare(discount, subtotal) })}
                        {follows && ` · ${t("orderWindow.discount.follows")}`}
                    </bdi>
                </p>
            )}
            <FloorRoomLine room={floorRoom} />
        </div>
    );
}
