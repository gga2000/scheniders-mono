"use client";

import { ArrowLeft, ArrowRight, Loader2, Phone } from "lucide-react";
import { nextStepOf } from "@/components/orders/card/full-card-actions";
import { PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useStatusLabel } from "@/hooks/use-status-label";
import { orderListTotal } from "@/lib/order-money";
import { validatePhoneDetailed } from "@/lib/order-utils";
import type { Order } from "@/lib/supabase";
import { formatIQD } from "@/lib/utils";

/** The words on the big button, by the status it moves the order to. */
const STEP_KEYS: Partial<Record<Order["status"], string>> = {
    contacted: "phone.orders.step.contacted",
    confirmed: "phone.orders.step.confirmed",
    in_transit: "phone.orders.step.inTransit",
    delivered: "phone.orders.step.delivered",
    completed: "phone.orders.step.completed",
};

interface PhoneOrderNextStepProps {
    order: Order;
    busy: boolean;
    onStep: (status: Order["status"]) => void;
}

/**
 * The top of an open order on a phone: who, how much, a call button, and one
 * big button for the step this order is waiting for (the same rule as the
 * computer card's main button). Every other status stays under «حالة ثانية».
 */
export function PhoneOrderNextStep({ order, busy, onStep }: PhoneOrderNextStepProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const statusLabel = useStatusLabel();
    const isReturn = Boolean(order.is_return);
    const next = nextStepOf(order, isReturn);
    const Arrow = language === "ar" ? ArrowLeft : ArrowRight;
    const canCall = validatePhoneDetailed(order.phone).isValid;
    const stepKey = next ? STEP_KEYS[next] : undefined;

    return (
        <section dir={dir} data-testid="phone-order-next-step" className="mb-3 overflow-hidden rounded-[26px] text-white" style={{ background: PHONE_LOOK.ink }}>
            <div className="flex items-center gap-3 px-5 pb-4 pt-5">
                <div className="min-w-0 flex-1">
                    <p className="truncate text-[20px] font-bold leading-tight">{order.customer_name}</p>
                    <bdi className="mt-1 block text-[26px] font-extrabold leading-none tracking-tight tabular-nums">{formatIQD(orderListTotal(order))}</bdi>
                </div>
                {canCall && (
                    <a
                        href={`tel:${order.phone}`}
                        aria-label={t("phone.orders.call")}
                        className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white/12 active:scale-95"
                    >
                        <Phone className="h-6 w-6" />
                    </a>
                )}
            </div>
            {next && (
                <div className="px-2 pb-2">
                    <button
                        type="button"
                        onClick={() => onStep(next)}
                        disabled={busy}
                        data-testid="phone-order-step"
                        className="flex min-h-[60px] w-full items-center justify-center gap-2 rounded-[20px] text-[18px] font-extrabold active:scale-[0.99] disabled:opacity-60"
                        style={{ background: PHONE_LOOK.gold, color: PHONE_LOOK.ink }}
                    >
                        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
                        {stepKey ? t(stepKey) : statusLabel(next, isReturn)}
                        <Arrow className="h-5 w-5" />
                    </button>
                </div>
            )}
        </section>
    );
}
