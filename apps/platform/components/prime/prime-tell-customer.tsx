"use client";

import { Copy, MessageCircle } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PrimeBoardOrder } from "@/hooks/use-prime-board";
import { toast } from "@/hooks/use-toast";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { primeCustomerLine } from "@/lib/prime/customer-line";

const button =
    "inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E7E5E4] bg-white px-3.5 text-[13px] font-semibold text-[#1E1E1E] transition-colors hover:bg-[#F5F3EF] dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10";

/** The answer to «وين طلبي؟», ready: read it, copy it, or open the customer's chat with it. */
export function PrimeTellCustomer({ order, view, cash, readAt }: { order: Pick<PrimeBoardOrder, "order_id" | "customer_name" | "phone">; view: PrimeShipmentView; cash: number; readAt: number }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const line = primeCustomerLine(view, order, cash, t, language, readAt);
    if (line === null) return null;
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(line);
            toast.success(t("prime.tell.copied"));
        } catch {
            toast.error(t("prime.calls.copyFailed"));
        }
    };
    return (
        <section data-prime-tell className="flex flex-col gap-3 rounded-[18px] border border-[#EFECE6] bg-white p-[18px] dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-foreground">{t("prime.tell.title")}</h3>
                <div className="flex gap-2">
                    <button type="button" onClick={() => void copy()} className={button}>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("prime.dayClose.copy")}
                    </button>
                    {order.phone !== "" && (
                        <button type="button" onClick={() => openWhatsAppChat(order.phone, line, t)} className={button}>
                            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            {t("prime.problems.whatsapp")}
                        </button>
                    )}
                </div>
            </div>
            <p dir={dir} className="rounded-2xl bg-[#F6F4EF] px-3.5 py-2.5 text-left text-[13px] leading-relaxed text-foreground dark:bg-white/5">
                {line}
            </p>
        </section>
    );
}
