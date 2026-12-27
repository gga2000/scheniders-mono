"use client";

import { useRef, type RefObject } from "react";
import type { CreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import { governorateChoices } from "@/components/orders/order-window/order-window-governorate";
import { PhoneSheet } from "@/components/mobile/shell/phone-sheet";
import { cn } from "@/lib/utils";

interface NewOrderGovernorateSheetProps {
    m: CreateOrderModel;
    open: boolean;
    onClose: () => void;
    /** Where the typing goes once a governorate is picked: the address. */
    next: RefObject<HTMLTextAreaElement | null>;
}

/** All eighteen at once, big enough for a thumb: no list to scroll and nothing to type. */
export function NewOrderGovernorateSheet({ m, open, onClose, next }: NewOrderGovernorateSheetProps) {
    const { t, language, formData, updateField } = m;
    const picked = useRef(false);
    return (
        <PhoneSheet
            open={open}
            onClose={onClose}
            title={t("orders.create.governorate")}
            bodyClassName="px-3"
            onCloseAutoFocus={(event) => {
                if (!picked.current) return;
                picked.current = false;
                // An address already typed is not opened again.
                if (formData.address_details) return;
                event.preventDefault();
                next.current?.focus();
            }}
            data-testid="phone-governorates"
        >
            <ul className="grid grid-cols-2 gap-1.5">
                {governorateChoices(language).map(({ gov, name, capital }) => {
                    const on = formData.city === gov.nameAr;
                    return (
                        <li key={gov.nameAr}>
                            <button
                                type="button"
                                aria-pressed={on}
                                onClick={() => {
                                    picked.current = true;
                                    updateField("city", gov.nameAr);
                                    onClose();
                                }}
                                className={cn("flex h-[54px] w-full flex-col justify-center rounded-[18px] px-4 text-start leading-tight", on ? "bg-foreground text-background" : "bg-foreground/[0.05] text-foreground active:bg-foreground/[0.12]")}
                            >
                                <span className="truncate text-[17px] font-bold">{name}</span>
                                {capital && <span className={cn("truncate text-[13px] font-medium", on ? "opacity-75" : "text-[var(--foreground-muted)]")}>{capital}</span>}
                            </button>
                        </li>
                    );
                })}
            </ul>
        </PhoneSheet>
    );
}
