"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { PaperStrips } from "@/components/celebrations/paper-strips";
import { HillStage } from "@/components/shared/hill-stage";
import { useLanguage } from "@/hooks/use-language";
import type { LookChoice, ShopLooksReply } from "@/lib/look-switch/contract";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import { DemoPanel } from "./demo-panel";
import { DonePanel } from "./done-panel";
import { FittingPanel } from "./fitting-panel";
import { LookTurn } from "./look-turn";
import { LookWindow } from "./look-window";
import { NowPanel } from "./now-panel";
import { SavedPanel } from "./saved-panel";
import { liveDoor } from "./shop-door";
import { ShopStage } from "./shop-stage";
import { StaffPanel } from "./staff-panel";
import { StageClose } from "./stage-close";
import { demoShop, dressedShop, ownShop } from "./staged-shops";
import { StageSteps, type StageStep } from "./stage-steps";
import { useLookRefusal } from "./use-look-refusal";
import { useSay } from "./use-say";
import { useShopWalk } from "./use-shop-walk";
import { useChangeLook, useFitting } from "./use-store-looks";
import { WaitingPanel } from "./waiting-panel";

/** What stands on the stage: the look's preview shop, the merchant's own in
 *  the look, or the two of their own with a line between. */
type View = "demo" | "mine" | "compare";

function viewsOf({ shop, isNow, isWaiting, open }: { shop: ShopLooksReply | null; isNow: boolean; isWaiting: boolean; open: boolean }): View[] {
    // What waits in the editor has edits of its own that only the editor shows.
    if (!shop || isWaiting) return ["demo"];
    // Nothing to compare the look with that the shop has already, nor a shop nobody has seen.
    if (isNow) return open ? ["demo", "mine"] : ["demo"];
    return open ? ["demo", "mine", "compare"] : ["demo", "mine"];
}

/** How a look was chosen. */
interface Chosen {
    /** Opens the shop as its customers now see it; null while it waits in the editor. */
    storeUrl: string | null;
}

export interface LookViewerProps {
    look: WallLook;
    /** The looks on the wall, to go through from here. */
    looks: readonly WallLook[];
    suits: boolean;
    /** Null for someone of the team, who looks and does not choose, and until it is read. */
    shop: ShopLooksReply | null;
    shopName: string;
    /** The shop's address, null while it has no customers. */
    liveUrl: string | null;
    /** Whether the plan keeps this look closed. */
    locked: boolean;
    /** On the merchant's own shop. */
    mine: boolean;
    goingBack: boolean;
    onTurn: (look: WallLook, mine: boolean) => void;
    onClose: () => void;
    onBack: () => void;
    /** The shop has another look: where to see it. */
    onChanged: (storeUrl: string | null) => void;
}

/** One look, opened: walk around in its preview shop, then in the merchant's
 *  own shop wearing it, and choose it. */
export function LookViewer({ look, looks, suits, shop, shopName, liveUrl, locked, mine, goingBack, onTurn, onClose, onBack, onChanged }: LookViewerProps) {
    const { t } = useLanguage();
    const say = useSay();
    const refuse = useLookRefusal();
    const fitting = useFitting();
    const change = useChangeLook();
    const [comparing, setComparing] = useState(false);
    const [chosen, setChosen] = useState<Chosen | null>(null);

    // Once chosen it is the look the shop has: the window still says how that went.
    const isNow = !chosen && shop?.status.look === look.id;
    const isWaiting = !chosen && shop?.status.waiting === look.id;
    const views = viewsOf({ shop, isNow, isWaiting, open: liveUrl !== null });
    const wanted: View = !mine ? "demo" : comparing ? "compare" : "mine";
    const view = views.includes(wanted) ? wanted : mine && views.includes("mine") ? "mine" : "demo";
    const trying = view !== "demo" && !isNow;

    // The shop wears the look the address names, however the merchant came to it: the button, the arrows, the browser's Back, a link.
    const choice: LookChoice = fitting.choice?.look === look.id ? fitting.choice : { look: look.id, keep_colors: fitting.choice?.keep_colors };
    const wear = useEffectEvent(() => {
        if (fitting.choice !== choice) fitting.put(choice);
    });
    useEffect(() => {
        if (trying) wear();
    }, [trying, look.id]);

    const worn = fitting.worn?.look === look.id ? fitting.worn : null;
    const name = say(look.name_i18n);
    const product = shop?.product_path ?? null;
    const staged =
        view === "demo"
            ? demoShop(look, name, t("looks.frame.demo", { name }))
            : isNow && shop && liveUrl
              ? ownShop(liveUrl, shopName, t("looks.now.frame"), product, shop.ordering)
              : dressedShop(look, worn, shopName, t("looks.frame.mine", { name }), product);
    const walk = useShopWalk(staged.id, staged.places);

    const show = (next: View) => {
        // Nobody orders in a line between two pages: the shop as it is has an empty cart.
        if (next === "compare" && walk.place === "order") walk.go("home");
        setComparing(next === "compare");
        if ((next !== "demo") !== mine) onTurn(look, next !== "demo");
    };

    const choose = (how: "live" | "draft") => {
        change.mutate(
            { ...choice, how },
            {
                onSuccess: (reply) => {
                    setComparing(false);
                    setChosen({ storeUrl: reply.store_url });
                    onChanged(reply.store_url);
                },
                onError: refuse,
            },
        );
    };

    const steps: StageStep<View>[] = views.map((v) => ({ value: v, text: t(`looks.view.${v}`) }));
    const live = chosen?.storeUrl ?? null;

    return (
        <LookWindow
            look={look}
            onClose={onClose}
            stage={
                <ShopStage
                    look={look}
                    shop={staged}
                    walk={walk}
                    before={view === "compare" && liveUrl ? { door: liveDoor(liveUrl), title: t("looks.frame.before") } : null}
                    busy={trying && fitting.dressing}
                    scene={live && <HillStage className="absolute inset-0">{null}</HillStage>}
                    over={live && <PaperStrips wide />}
                    top={
                        <>
                            <StageClose />
                            {!chosen && (
                                steps.length > 1
                                    ? <StageSteps label={t("looks.view")} steps={steps} value={view} onPick={show} />
                                    : <span className="looks-pill">{t("looks.view.demo")}</span>
                            )}
                        </>
                    }
                    turn={!chosen && <LookTurn look={look} looks={looks} onTurn={(next) => onTurn(next, mine)} />}
                />
            }
            panel={
                chosen ? (
                    live ? (
                        <DonePanel storeUrl={live} goingBack={goingBack} onBack={onBack} />
                    ) : (
                        <SavedPanel open={shop?.status.open ?? false} goingBack={goingBack} onBack={onBack} />
                    )
                ) : !shop ? (
                    <StaffPanel look={look} suits={suits} />
                ) : isNow ? (
                    <NowPanel look={look} suits={suits} />
                ) : isWaiting ? (
                    <WaitingPanel look={look} suits={suits} />
                ) : view === "demo" ? (
                    <DemoPanel look={look} suits={suits} locked={locked} onTry={() => show("mine")} />
                ) : (
                    <FittingPanel
                        look={look}
                        suits={suits}
                        shop={shop}
                        choice={choice}
                        worn={worn?.reply ?? null}
                        ready={worn !== null && !fitting.dressing && fitting.error === null}
                        failed={fitting.error !== null && !fitting.dressing}
                        locked={locked}
                        choosing={change.isPending ? change.variables.how : null}
                        onChange={fitting.put}
                        onRetry={() => fitting.put(choice)}
                        onChoose={choose}
                    />
                )
            }
        />
    );
}
