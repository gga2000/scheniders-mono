"use client";

import { Layers, Percent, ShoppingBag, Sparkles, Timer, Truck, type LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { useLanguage } from "@/hooks/use-language";

export type NewOfferKind = "free_delivery" | "discount" | "qty" | "form" | "after_other" | "after_last";

/** In the order the shopper meets them: the cart, the product page, the order form, after the order. */
const KINDS: ReadonlyArray<{ key: NewOfferKind; icon: LucideIcon }> = [
    { key: "free_delivery", icon: Truck },
    { key: "discount", icon: Percent },
    { key: "qty", icon: Layers },
    { key: "form", icon: ShoppingBag },
    { key: "after_other", icon: Sparkles },
    { key: "after_last", icon: Timer },
];

/** The one door to a new offer: what kind, each opening its own screen. */
export function NewOfferDialog({ onPick, onClose }: { onPick: (kind: NewOfferKind) => void; onClose: () => void }) {
    const { t } = useLanguage();
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="md:max-w-3xl" data-testid="offers-recipes">
                <DialogHeader>
                    <DialogTitle>{t("offers.recipes")}</DialogTitle>
                    <DialogDescription className="text-left" dir="auto">
                        {t("offers.recipesHint")}
                    </DialogDescription>
                </DialogHeader>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {KINDS.map(({ key, icon: Icon }) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => onPick(key)}
                            data-testid={`offers-recipe-${key}`}
                            className="group flex min-h-40 flex-col items-start gap-3 rounded-[22px] border border-[var(--card-border)] p-4 text-left text-foreground transition-colors hover:border-[var(--ink)] dark:hover:border-[#EFFF00]"
                        >
                            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--card-border)]/60 transition-colors group-hover:bg-[#EFFF00] group-hover:text-[#121212]">
                                <Icon className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <span className="flex flex-col gap-1">
                                <span dir="auto" className="text-left text-sm font-bold">
                                    {t(`offers.recipe.${key}.title`)}
                                </span>
                                <span dir="auto" className="text-left text-xs leading-relaxed text-muted">
                                    {t(`offers.recipe.${key}.body`)}
                                </span>
                            </span>
                        </button>
                    ))}
                </div>
            </DialogContent>
        </Dialog>
    );
}
