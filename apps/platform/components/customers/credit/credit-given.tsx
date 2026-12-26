"use client";

import { MessageCircle, Undo2 } from "lucide-react";
import { useTakeBackCredit } from "@/hooks/use-customer-credit";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useStorefrontUrl } from "@/hooks/use-storefront-url";
import { useTenant } from "@/hooks/use-tenant";
import { toast } from "@/hooks/use-toast";
import { creditDay, creditLink, creditMessage, type GivenCredit } from "@/lib/customer-credit";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { formatIQD } from "@/lib/utils";
import type { CreditFor } from "./credit-panel";

/** Right after giving: the amount that waits, the message to the customer, and a way back. */
export function CreditGiven({ given, to, onUndone }: { given: GivenCredit; to: CreditFor; onUndone: () => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const tenant = useTenant().data;
    const storeUrl = useStorefrontUrl(tenant?.slug ?? "", tenant?.id ?? null);
    const takeBack = useTakeBackCredit();

    const tell = () =>
        openWhatsAppChat(
            to.phone,
            creditMessage({ name: to.name, amount: given.amount_iqd, lastDay: given.last_day, link: creditLink(storeUrl, given.link_code), orderNumber: to.order?.number }),
            t,
        );
    const undo = () =>
        takeBack.mutate(given.id, {
            onSuccess: () => {
                toast.success(t("credit.tookBack"));
                onUndone();
            },
            onError: () => toast.error(t("credit.error.takeBackFailed")),
        });

    return (
        <div className="flex flex-col items-center gap-1 px-4 pb-4 pt-5 text-center" data-credit-given="">
            <span className="text-[34px] font-extrabold leading-none max-md:text-[44px] tabular-nums text-[#6a2a35] dark:text-[#ffd29a]">{formatIQD(given.amount_iqd)}</span>
            <p dir={dir} className="text-[14px] font-bold text-foreground max-md:mt-1 max-md:text-[17px]">{t("credit.given")}</p>
            <p dir={dir} className="text-xs text-muted max-md:text-[15px]">{t("credit.until", { date: creditDay(given.last_day, language) })}</p>
            <button
                type="button"
                onClick={tell}
                disabled={!tenant}
                className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#128c4b] text-sm font-bold text-white transition-colors hover:bg-[#0f7a41] disabled:opacity-60 max-md:h-14 max-md:rounded-[20px] max-md:text-[17px]"
            >
                <MessageCircle className="size-[18px]" aria-hidden="true" />
                {t("credit.sendWhatsapp")}
            </button>
            <button
                type="button"
                onClick={undo}
                disabled={takeBack.isPending}
                className="inline-flex h-9 items-center gap-1.5 text-[13px] font-semibold text-muted transition-colors hover:text-foreground disabled:opacity-50 max-md:h-12 max-md:text-[16px]"
            >
                <Undo2 className="size-4" aria-hidden="true" />
                {t("credit.takeBack")}
            </button>
        </div>
    );
}
