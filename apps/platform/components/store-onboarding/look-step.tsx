"use client";

import "@/components/store-looks/looks.css";
import { balooArabic } from "@/app/fonts/baloo";
import { LazyPart, warmPart } from "@/components/layout/lazy-part";
import { PlanLockedRow } from "@/components/plans/plan-gate";
import { AskForChange } from "@/components/store-looks/ask-for-change";
import { closeLook, openLook, turnToLook, useLookAddress } from "@/components/store-looks/look-address";
import { LookFilters } from "@/components/store-looks/look-filters";
import { LookGrid } from "@/components/store-looks/look-grid";
import { useLookShelf } from "@/components/store-looks/look-shelf";
import { useLanguage } from "@/hooks/use-language";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { WALL_LOOKS, wallLook, type WallLook } from "@/lib/look-shops/wall-looks";
import { cn } from "@/lib/utils";

const loadPicker = () => import("@/components/store-looks/look-picker").then((m) => m.LookPicker);

/** The setup's look: the same wall as /store/looks, each picture a whole shop
 *  to open. The one recommended for the trade leads it and is picked already. */
export function LookStep({ lookId, recommendedId, trades, onPick }: {
    lookId: string;
    recommendedId: string;
    /** What the shop sells. */
    trades: readonly string[];
    onPick: (lookId: string) => void;
}) {
    const { t } = useLanguage();
    // Start keeps one look, the one recommended for the trade (plans phase 2, round 4).
    const allLooks = usePlanFeature("store.looks").allowed;
    const shelf = useLookShelf(trades, recommendedId);
    const opened = wallLook(useLookAddress().look);
    const isLocked = (look: WallLook) => !allLooks && look.id !== recommendedId;

    return (
        <div className={cn("looks", balooArabic.variable)}>
            <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
                <div>
                    <h2 className="text-lg font-bold">{t("wizard.template.heading")}</h2>
                    <p className="mt-1 text-(--looks-soft)">{t("wizard.template.subtitle")}</p>
                </div>
                <AskForChange className="max-sm:w-full" />
            </div>
            {!allLooks && <PlanLockedRow feature="store.looks" body={t("gate.store.looks.row", { total: WALL_LOOKS.length })} className="mt-4" />}
            <div className="mb-5 mt-4">
                <LookFilters shelf={shelf} />
            </div>
            <LookGrid
                shelf={shelf}
                tagOf={(look) => (look.id === lookId ? "picked" : null)}
                isLocked={isLocked}
                onOpen={(look) => openLook(look.id, false)}
                onNear={() => warmPart(loadPicker)}
            />
            {opened && (
                <LazyPart
                    load={loadPicker}
                    when
                    onFail={closeLook}
                    props={{
                        look: opened,
                        looks: shelf.looks,
                        suits: shelf.suits(opened),
                        locked: isLocked(opened),
                        onTurn: (look) => turnToLook(look.id, false),
                        onClose: closeLook,
                        onPick: (look) => {
                            onPick(look.id);
                            closeLook();
                        },
                    }}
                />
            )}
        </div>
    );
}
