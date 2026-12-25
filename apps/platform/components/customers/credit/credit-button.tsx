"use client";

import { useState } from "react";
import { HandCoins } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { PhoneSheet } from "@/components/mobile/shell/phone-sheet";
import { useCreditCard } from "@/hooks/use-customer-credit";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn, formatIQD } from "@/lib/utils";
import { CreditPanel, type CreditFor } from "./credit-panel";

interface CreditButtonProps {
    to: CreditFor;
    /** The look of the buttons it sits beside. */
    className: string;
    iconClassName?: string;
}

/**
 * «رصيد ترضية» beside a customer's name. It says the amount when the number
 * already holds credit. Hidden while unknown, for a number that cannot hold
 * credit, and for a person who may not give it on a number that has none.
 * It opens beside the button; on a phone, as a sheet.
 */
export function CreditButton({ to, className, iconClassName = "h-3 w-3" }: CreditButtonProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const isPhone = useIsMobile();
    const [open, setOpen] = useState(false);
    const { data: card } = useCreditCard(to.phone);
    if (!card || (!card.can_give && card.left_iqd === 0)) return null;

    const has = card.left_iqd > 0;
    const button = (
        <button
            type="button"
            onClick={isPhone ? () => setOpen(true) : undefined}
            className={cn(className, has && "border-[#e0b27a] bg-[#ffd29a]/35 text-[#6a2a35] hover:bg-[#ffd29a]/55 dark:border-[#ffd29a]/40 dark:bg-[#ffd29a]/10 dark:text-[#ffd29a]")}
            data-credit-button={has ? "has" : "none"}
        >
            <HandCoins className={cn("shrink-0", iconClassName)} aria-hidden="true" />
            <bdi dir={dir} className="tabular-nums">{has ? t("credit.has", { amount: formatIQD(card.left_iqd) }) : t("credit.title")}</bdi>
        </button>
    );
    if (isPhone) {
        return (
            <>
                {button}
                <PhoneSheet open={open} onClose={() => setOpen(false)} title={t("credit.title")} bodyClassName="px-0">
                    <CreditPanel card={card} to={to} />
                </PhoneSheet>
            </>
        );
    }
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>{button}</PopoverTrigger>
            <PopoverContent align="start" sideOffset={6} collisionPadding={16} className="w-[340px] overflow-hidden rounded-2xl border-[var(--card-border)] bg-[var(--card-bg)] p-0 shadow-xl">
                <CreditPanel card={card} to={to} />
            </PopoverContent>
        </Popover>
    );
}
