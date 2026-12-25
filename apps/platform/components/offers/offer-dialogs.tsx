"use client";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { useLanguage } from "@/hooks/use-language";
import { formatIQD } from "@/lib/utils";
import { DANGER_BTN, QUIET_BTN } from "./offers-ui";

/** Saving or switching on an offer priced below cost: say what it loses on
 *  each delivered order (when this member may see cost), then let them. */
export function LossDialog({
    lossPerUnit,
    busy,
    onConfirm,
    onCancel,
    kind = "offer",
}: {
    lossPerUnit: number | null;
    /** A quantity offer carries no «يخسر» mark, so its words leave it out. */
    kind?: "offer" | "ladder";
    busy: boolean;
    onConfirm: () => void;
    onCancel: () => void;
}) {
    const { t } = useLanguage();
    // Without the cost, the server warns early on purpose, so the words say "may".
    const known = lossPerUnit !== null && lossPerUnit > 0;
    return (
        <Dialog open onOpenChange={(open) => !open && onCancel()}>
            <DialogContent className="md:max-w-md" data-testid="offers-loss-dialog">
                <DialogHeader>
                    <DialogTitle>{t(known ? "offers.loss.title" : "offers.loss.titleUnknown")}</DialogTitle>
                    <DialogDescription className="text-left" dir="auto">
                        {known
                            ? t(kind === "ladder" ? "offers.qty.loss.body" : "offers.loss.body", { amount: formatIQD(lossPerUnit) })
                            : t(kind === "ladder" ? "offers.qty.loss.bodyUnknown" : "offers.loss.bodyUnknown")}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter className="gap-2">
                    <button type="button" onClick={onCancel} className={QUIET_BTN}>
                        {t("offers.loss.back")}
                    </button>
                    <button type="button" onClick={onConfirm} disabled={busy} className={DANGER_BTN} data-testid="offers-loss-confirm">
                        {t("offers.loss.confirm")}
                    </button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export function DeleteOfferDialog({ title, busy, onConfirm, onCancel }: { title: string; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
    const { t } = useLanguage();
    return (
        <Dialog open onOpenChange={(open) => !open && onCancel()}>
            <DialogContent className="md:max-w-md" data-testid="offers-delete-dialog">
                <DialogHeader>
                    <DialogTitle>{t("offers.card.deleteTitle")}</DialogTitle>
                    <DialogDescription className="text-left" dir="auto">
                        <span className="block font-semibold text-foreground">{title}</span>
                        {t("offers.card.deleteBody")}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter className="gap-2">
                    <button type="button" onClick={onCancel} className={QUIET_BTN}>
                        {t("offers.card.close")}
                    </button>
                    <button type="button" onClick={onConfirm} disabled={busy} className={DANGER_BTN} data-testid="offers-delete-confirm">
                        {t("offers.card.deleteConfirm")}
                    </button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
