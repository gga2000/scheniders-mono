"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { Switch } from "@scheniders/ui/switch";
import { useLanguage } from "@/hooks/use-language";
import type { BuilderOfferRow } from "@/lib/offers/builder-model";
import { DANGER_BTN, QUIET_BTN } from "../offers-ui";

/** Asks before a code or a creator goes, and says what goes with it: the
 *  discounts nothing else opens go too, unless the merchant keeps them. */
export function DeleteDialog({ name, body, offers, busy, onConfirm, onCancel }: { name: string; body: string; offers: readonly BuilderOfferRow[]; busy: boolean; onConfirm: (offerIds: string[]) => void; onCancel: () => void }) {
    const { t } = useLanguage();
    const [offersToo, setOffersToo] = useState(true);
    return (
        <Dialog open onOpenChange={(open) => !open && onCancel()}>
            <DialogContent className="md:max-w-md" data-testid="offer-delete-dialog">
                <DialogHeader>
                    <DialogTitle dir="auto">{t("offers.cd.del.title", { name })}</DialogTitle>
                    <DialogDescription className="text-left" dir="auto">
                        {body}
                    </DialogDescription>
                </DialogHeader>
                {offers.length > 0 && (
                    <label className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] px-4 py-3">
                        <span className="flex min-w-0 flex-col gap-0.5">
                            <span className="text-left text-sm font-semibold text-foreground">{t("offers.cd.del.offer")}</span>
                            <span className="truncate text-left text-xs text-muted" dir="auto">
                                {offers.map((o) => o.name).join(" · ")}
                            </span>
                        </span>
                        <Switch checked={offersToo} onCheckedChange={setOffersToo} data-testid="offer-delete-offer" />
                    </label>
                )}
                <DialogFooter className="mt-4 gap-2">
                    <button type="button" onClick={onCancel} className={QUIET_BTN}>
                        {t("offers.cd.n.cancel")}
                    </button>
                    <button type="button" onClick={() => onConfirm(offersToo ? offers.map((o) => o.id) : [])} disabled={busy} className={DANGER_BTN} data-testid="offer-delete-confirm">
                        {t("offers.cd.delete")}
                    </button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
