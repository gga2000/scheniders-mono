"use client";

import { PlanLockedRow } from "@/components/plans/plan-gate";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import { AboutLook } from "./about-look";
import { AskForChange } from "./ask-for-change";
import { LookTurn } from "./look-turn";
import { LookWindow } from "./look-window";
import { ShopStage } from "./shop-stage";
import { StageClose } from "./stage-close";
import { demoShop } from "./staged-shops";
import { useSay } from "./use-say";
import { useShopWalk } from "./use-shop-walk";

export interface LookPickerProps {
    look: WallLook;
    /** The looks on the wall, to go through from here. */
    looks: readonly WallLook[];
    suits: boolean;
    /** Whether the plan keeps this look closed. */
    locked: boolean;
    onTurn: (look: WallLook) => void;
    onClose: () => void;
    onPick: (look: WallLook) => void;
}

/** One look, opened in the first setup: there is no shop yet to try it on, so
 *  its preview shop is what there is to see, and then to choose. */
export function LookPicker({ look, looks, suits, locked, onTurn, onClose, onPick }: LookPickerProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const say = useSay();
    const name = say(look.name_i18n);
    const shop = demoShop(look, name, t("looks.frame.demo", { name }));
    const walk = useShopWalk(shop.id, shop.places);

    return (
        <LookWindow
            look={look}
            onClose={onClose}
            stage={
                <ShopStage
                    look={look}
                    shop={shop}
                    walk={walk}
                    top={
                        <>
                            <StageClose />
                            <span className="looks-pill">{t("looks.view.demo")}</span>
                        </>
                    }
                    turn={<LookTurn look={look} looks={looks} onTurn={onTurn} />}
                />
            }
            panel={
                <AboutLook
                    look={look}
                    suits={suits}
                    act={
                        locked ? (
                            <PlanLockedRow feature="store.looks" />
                        ) : (
                            <>
                                <button type="button" onClick={() => onPick(look)} className="looks-go w-full">{t("looks.pick")}</button>
                                <p dir={dir} className="text-center text-[15px] text-(--looks-soft)">{t("looks.pick.note")}</p>
                            </>
                        )
                    }
                >
                    <AskForChange look={look} className="mt-auto" />
                </AboutLook>
            }
        />
    );
}
