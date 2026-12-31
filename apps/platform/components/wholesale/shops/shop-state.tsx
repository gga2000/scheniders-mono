"use client";

import { useLanguage } from "@/hooks/use-language";
import { agoText } from "@/lib/wholesale/words";
import { daysAgo, shortDay } from "@/lib/wholesale/days";
import type { HomeShop } from "@/lib/wholesale/schemas";
import { cn, formatCount } from "@/lib/utils";
import { RED_WORDS } from "../look";

/** The one line that matters about a shop: it says the account is wrong, money past its day, its next step, goods of his that stand there, else its last payment. */
export function ShopState({ today, shop, className }: { today: string; shop: HomeShop; className?: string }) {
    const { t } = useLanguage();
    if (shop.differs_on) return <span className={cn("font-bold", RED_WORDS, className)}>{t("wholesale.state.differs")}</span>;
    if (shop.late > 0 && shop.late_since) return <span className={cn("font-bold", RED_WORDS, className)}>{t("wholesale.state.late", { amount: formatCount(shop.late), count: daysAgo(today, shop.late_since) })}</span>;
    if (shop.plan?.agreed_on && shop.plan.next_on && shop.plan.next_amount) return <span className={cn("font-bold text-foreground", className)}>{t("wholesale.state.plan", { amount: formatCount(shop.plan.next_amount), day: shortDay(shop.plan.next_on) })}</span>;
    if (shop.trial_pieces > 0) return <span className={cn("font-bold text-foreground", className)}>{t("wholesale.state.trial", { pieces: t("wholesale.n.pieces", { count: shop.trial_pieces }) })}</span>;
    const text = shop.last_pay ? t("wholesale.state.lastPay", { ago: agoText(t, today, shop.last_pay) }) : shop.last_list ? t("wholesale.state.noPay") : t("wholesale.state.newShop");
    return <span className={cn("text-muted-foreground", className)}>{text}</span>;
}

/** How full its limit is. Over it, the line says by how much. */
export function LimitBar({ shop }: { shop: Pick<HomeShop, "balance" | "debt_limit"> }) {
    const { t } = useLanguage();
    const owes = Math.max(0, shop.balance);
    const over = owes - shop.debt_limit;
    const full = over > 0 ? 100 : shop.debt_limit > 0 ? (owes / shop.debt_limit) * 100 : 0;
    return (
        <div className="grid gap-1.5">
            <div className="h-[9px] overflow-hidden rounded-full bg-[#f1ebdf] dark:bg-white/[0.08]"><div className={cn("h-full rounded-full", over > 0 ? "bg-[#f0a04b]" : "bg-foreground")} style={{ width: `${full}%` }} /></div>
            <p className={cn("text-[13px] font-semibold", over > 0 ? "font-bold text-[#6b4208] dark:text-[#ffd29a]" : "text-muted-foreground")}>{over > 0 ? t("wholesale.limit.over", { limit: formatCount(shop.debt_limit), over: formatCount(over) }) : t("wholesale.limit", { limit: formatCount(shop.debt_limit) })}</p>
        </div>
    );
}
