"use client";

import { ArrowRight, Lightbulb, TrendingUp } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { OfferSuggestion } from "@/lib/offers/offer-suggestions";
import type { OfferProduct } from "@/lib/offers/offers-view";
import { cn, formatIQD } from "@/lib/utils";
import { CARD, PRIMARY_BTN, ProductThumb, QUIET_BTN } from "./offers-ui";

/**
 * «فيرمي لاحظ»: at most two offer ideas from the shop's own orders, each
 * with what was seen, the offer it makes and, for members who may see
 * cost, what it earns. «سوّيه» opens the editor filled in; «مو هسه»
 * hides the idea for 30 days.
 */
export function OfferIdeas({
    ideas,
    products,
    canSeeCost,
    busy,
    onMake,
    onDismiss,
}: {
    ideas: readonly OfferSuggestion[];
    products: ReadonlyMap<string, OfferProduct>;
    canSeeCost: boolean;
    busy: boolean;
    onMake: (idea: OfferSuggestion) => void;
    onDismiss: (idea: OfferSuggestion) => void;
}) {
    const { t } = useLanguage();
    if (ideas.length === 0) return null;
    return (
        <section className={cn(CARD, "relative flex overflow-hidden shadow-[0_18px_40px_-34px_rgba(30,30,30,0.55)]")} data-testid="offers-ideas">
            <div className="flex w-[220px] shrink-0 flex-col justify-center gap-2 bg-[#EFFF00] max-md:bg-[#ffd29a] px-5 py-4 text-[#121212]">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#121212]/[0.08]">
                    <Lightbulb className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="text-left text-lg font-black leading-tight" dir="auto">
                    {t("offers.ideas.title")}
                </h2>
                <p className="text-left text-xs font-semibold text-[#121212]/70" dir="auto">
                    {t("offers.ideas.hint")}
                </p>
            </div>
            <span aria-hidden="true" className="absolute bottom-3 left-[219px] top-3 border-l-2 border-dashed border-[#121212]/15" />
            <div className="flex min-w-0 flex-1 flex-col divide-y divide-[var(--card-border)]">
                {ideas.map((idea) => {
                    const from = products.get(idea.fromId);
                    const to = products.get(idea.toId);
                    const names = {
                        from: from?.short_name || from?.name || "…",
                        to: to?.short_name || to?.name || "…",
                    };
                    const cost = to?.cost != null && to.cost > 0 ? Math.round(to.cost) : null;
                    return (
                        <article key={idea.key} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-6 py-4" data-testid={`offers-idea-${idea.kind}`}>
                            <div className="flex shrink-0 items-center gap-2">
                                <ProductThumb src={from?.image_url} size={52} className="rounded-2xl" />
                                <ArrowRight className="h-4 w-4 text-muted" aria-hidden="true" />
                                <ProductThumb src={to?.image_url} size={52} className="rounded-2xl ring-2 ring-[#EFFF00]" />
                            </div>
                            <div className="flex min-w-[260px] flex-1 flex-col gap-1">
                                <p className="text-left text-xs text-muted" dir="auto">
                                    {t(`offers.ideas.${idea.kind}`, {
                                        count: idea.count,
                                        ...names,
                                    })}
                                </p>
                                <p className="text-left text-[15px] font-bold leading-6 text-foreground" dir="auto">
                                    {t(`offers.ideas.pitch.${idea.kind}`, {
                                        ...names,
                                        price: formatIQD(idea.price),
                                    })}{" "}
                                    <span className="text-sm font-normal text-muted">
                                        {t("offers.ideas.instead", {
                                            price: formatIQD(idea.storePrice),
                                        })}
                                    </span>
                                </p>
                            </div>
                            {canSeeCost && cost !== null && (
                                <p
                                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#0E9F6E]/10 px-3 py-1.5 text-left text-xs font-bold text-[#0E9F6E] dark:text-emerald-400"
                                    dir="auto"
                                    data-testid="offers-idea-earns"
                                >
                                    <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    {t("offers.ideas.earns", {
                                        amount: formatIQD(idea.price - cost),
                                    })}
                                </p>
                            )}
                            <div className="flex shrink-0 gap-2">
                                <button type="button" onClick={() => onMake(idea)} className={cn(PRIMARY_BTN, "h-10")} data-testid="offers-idea-make">
                                    {t("offers.ideas.do")}
                                </button>
                                <button type="button" onClick={() => onDismiss(idea)} disabled={busy} className={cn(QUIET_BTN, "h-10")} data-testid="offers-idea-dismiss">
                                    {t("offers.ideas.notNow")}
                                </button>
                            </div>
                        </article>
                    );
                })}
            </div>
        </section>
    );
}
