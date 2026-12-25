"use client";

import { FieldError, invalidField } from "@/components/orders/create-order/field-error";
import type { CreateOrderModel, TakePricing } from "@/components/orders/create-order/use-create-order-model";
import { OrderSection } from "@/components/mobile/orders/open-order/parts";
import { PHONE_INPUT, PhoneField, PhoneFields } from "@/components/mobile/shell/phone-field";
import { PhonePills } from "@/components/mobile/shell/phone-pills";
import { cn } from "@/lib/utils";
import { TAKE_KINDS } from "@/types/order";

const PRICING: readonly TakePricing[] = ["free", "set"];

/** Stock that leaves without a sale: who took it and whether they pay for it. Stands where the customer and the money stand on a sale. */
export function NewOrderTake({ m }: { m: CreateOrderModel }) {
    const { t, takeKind, setTakeKind, takenBy, setTakenBy, takePricing, setTakePricing, errors } = m;
    return (
        <OrderSection title={t("orders.create.takenBy")} className="px-3 [&>header]:px-2">
            <PhonePills
                on="sheet"
                className="-mx-3 px-4 pb-3 pt-0"
                pills={TAKE_KINDS.map((kind) => ({ id: kind, label: t(`orders.create.takeKind.${kind}`), count: null, on: kind === takeKind, pick: () => setTakeKind(kind) }))}
            />
            <PhoneFields>
                <PhoneField htmlFor="create-order-taken-by" label={t("phone.newOrder.name")} aside={takeKind === "sample" && t("orders.create.optional")} refused={Boolean(errors.taken_by)} note={<FieldError field="taken_by" error={errors.taken_by} className="text-red-700 dark:text-red-300" />}>
                    <input id="create-order-taken-by" value={takenBy} onChange={(event) => setTakenBy(event.target.value)} placeholder={t("phone.newOrder.nameExample")} maxLength={80} autoComplete="off" enterKeyHint="done" {...invalidField("taken_by", errors.taken_by)} className={PHONE_INPUT} />
                </PhoneField>
                <div role="radiogroup" aria-label={t("orders.create.takePrice")} className="grid grid-cols-2 gap-1.5 p-1.5">
                    {PRICING.map((pricing) => (
                        <button key={pricing} type="button" role="radio" aria-checked={takePricing === pricing} onClick={() => setTakePricing(pricing)} className={cn("min-h-[52px] rounded-[19px] text-[16px] font-bold", takePricing === pricing ? "bg-foreground text-background" : "text-foreground active:bg-foreground/[0.06]")}>
                            {t(`orders.create.takePricing.${pricing}`)}
                        </button>
                    ))}
                </div>
            </PhoneFields>
            <p className="px-2 pt-3 text-[14px] leading-snug text-[var(--foreground-muted)]">{t(takePricing === "set" ? "orders.create.takePaidHint" : "orders.create.takeNote")}</p>
        </OrderSection>
    );
}
