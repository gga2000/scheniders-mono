"use client";

import { ArrowRight, Lightbulb } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { OfferSuggestion } from "@/lib/offers/offer-suggestions";
import type { OfferProduct } from "@/lib/offers/offers-view";
import { cn, formatIQD } from "@/lib/utils";
import { CARD, PRIMARY_BTN, ProductThumb, QUIET_BTN } from "./offers-ui";

/** The count's word form: 2 has its own (زبونين، طلبين), 3-10 and 11+ differ in Arabic. */
const countForm = (n: number) => (n === 2 ? "two" : n <= 10 ? "few" : "many");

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
        <section className={cn(CARD, "flex flex-col gap-4 p-5")} data-testid="offers-ideas">
            <div className="flex items-start gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#EFFF00] text-[#121212]">
                    <Lightbulb className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                    <h2 className="text-left text-base font-bold text-foreground" dir="auto">
                        {t("offers.ideas.title")}
                    </h2>
                    <p className="text-left text-xs text-muted" dir="auto">
                        {t("offers.ideas.hint")}
                    </p>
                </div>
            </div>
            <div className={cn("grid gap-3", ideas.length > 1 && "lg:grid-cols-2")}>
                {ideas.map((idea) => {
                    const from = products.get(idea.fromId);
                    const to = products.get(idea.toId);
                    const names = {
                        from: from?.short_name || from?.name || "…",
                        to: to?.short_name || to?.name || "…",
                    };
                    const cost = to?.cost != null && to.cost > 0 ? Math.round(to.cost) : null;
                    return (
                        <article
                            key={idea.key}
                            className="flex flex-col gap-3 rounded-2xl border border-[var(--card-border)] p-4"
                            data-testid={`offers-idea-${idea.kind}`}
                        >
                            <div className="flex items-center gap-2">
                                <ProductThumb src={from?.image_url} size={36} />
                                <ArrowRight className="h-4 w-4 text-muted" aria-hidden="true" />
                                <ProductThumb src={to?.image_url} size={36} />
                            </div>
                            <p className="text-left text-sm text-foreground" dir="auto">
                                {t(`offers.ideas.${idea.kind}.${countForm(idea.count)}`, {
                                    count: idea.count,
                                    ...names,
                                })}
                            </p>
                            <p className="text-left text-sm font-semibold text-foreground" dir="auto">
                                {t(`offers.ideas.pitch.${idea.kind}`, {
                                    ...names,
                                    price: formatIQD(idea.price),
                                })}{" "}
                                <span className="font-normal text-muted">
                                    {t("offers.ideas.instead", {
                                        price: formatIQD(idea.storePrice),
                                    })}
                                </span>
                            </p>
                            {canSeeCost && cost !== null && (
                                <p className="text-left text-xs font-semibold text-[#0E9F6E]" dir="auto" data-testid="offers-idea-earns">
                                    {t("offers.ideas.earns", {
                                        amount: formatIQD(idea.price - cost),
                                    })}
                                </p>
                            )}
                            <div className="flex gap-2">
                                <button type="button" onClick={() => onMake(idea)} className={cn(PRIMARY_BTN, "h-10")} data-testid="offers-idea-make">
                                    {t("offers.ideas.do")}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onDismiss(idea)}
                                    disabled={busy}
                                    className={cn(QUIET_BTN, "h-10")}
                                    data-testid="offers-idea-dismiss"
                                >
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
