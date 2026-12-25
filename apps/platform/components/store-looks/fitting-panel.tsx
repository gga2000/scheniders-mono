"use client";

import { Switch } from "@scheniders/ui/switch";
import { PlanLockedRow } from "@/components/plans/plan-gate";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import type { LookChoice, ShopLooksReply, TriedLookReply } from "@/lib/look-switch/contract";
import { AskForChange } from "./ask-for-change";
import { ColorChoice } from "./color-choice";
import { LeftoverList } from "./leftover-list";
import { LookLine } from "./look-line";
import { LookPanel } from "./look-panel";
import { useSay } from "./use-say";

/** Beside the merchant's own shop in a look: how it is put on, and making it
 *  theirs. */
export function FittingPanel({ look, suits, shop, choice, worn, ready, failed, locked, choosing, onChange, onRetry, onChoose }: {
    look: WallLook;
    suits: boolean;
    shop: ShopLooksReply;
    /** What was asked for last. */
    choice: LookChoice;
    /** The shop as it stands dressed; null until it is for the first time. */
    worn: TriedLookReply | null;
    /** What stands on the stage is what was asked for. */
    ready: boolean;
    failed: boolean;
    locked: boolean;
    /** The look is being put on the shop for good. */
    choosing: "live" | "draft" | null;
    onChange: (choice: LookChoice) => void;
    onRetry: () => void;
    onChoose: (how: "live" | "draft") => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const say = useSay();
    const { open, unpublished } = shop.status;
    const held = !ready || choosing !== null;
    const busy = choosing && t("looks.choose.busy");

    return (
        <LookPanel
            title={say(look.name_i18n)}
            line={<LookLine look={look} suits={suits} />}
            act={
                failed ? (
                    <>
                        <p role="alert" dir={dir} className="text-left">{t("looks.error.try")}</p>
                        <button type="button" onClick={onRetry} className="looks-quiet w-full">{t("orders.ui.tryAgain")}</button>
                    </>
                ) : locked ? (
                    <PlanLockedRow feature="store.looks" />
                ) : (
                    <>
                        <button type="button" disabled={held} onClick={() => onChoose(open ? "live" : "draft")} className="looks-go w-full">
                            {busy || t("looks.choose")}
                        </button>
                        {open && (
                            <button type="button" disabled={held} onClick={() => onChoose("draft")} className="looks-quiet w-full">
                                {t("looks.choose.draft")}
                            </button>
                        )}
                        <p dir={dir} className="text-center text-[15px] text-(--looks-soft)">{open ? t("looks.choose.note") : t("looks.choose.closed")}</p>
                    </>
                )
            }
        >
            <ColorChoice
                look={look.colors}
                mine={shop.colors}
                keepMine={choice.keep_colors ?? false}
                onPick={(keep_colors) => onChange({ ...choice, keep_colors })}
            />
            {worn && shop.ordering !== look.orders && (
                <div className="grid gap-2.5">
                    <p dir={dir} className="text-left font-semibold">{t(`looks.order.now.${worn.ordering}`)}</p>
                    <label className="flex cursor-pointer items-center justify-between gap-3">
                        <span dir={dir} className="text-left text-(--looks-soft)">{t("looks.order.keep")}</span>
                        <Switch checked={choice.keep_product_page ?? false} onCheckedChange={(keep_product_page) => onChange({ ...choice, keep_product_page })} />
                    </label>
                </div>
            )}
            {worn && worn.leftovers.length > 0 && (
                <LeftoverList parts={worn.leftovers} onSwitch={(id, on) => onChange({ ...choice, parts: { ...choice.parts, [id]: on } })} />
            )}
            {worn && worn.our_photos > 0 && <p dir={dir} className="text-left text-[15px] text-(--looks-soft)">{t("looks.photos", { count: worn.our_photos })}</p>}
            {unpublished && <p dir={dir} className="text-left text-[15px] text-(--looks-soft)">{t("looks.unpublished")}</p>}
            <AskForChange look={look} className="mt-auto" />
        </LookPanel>
    );
}
