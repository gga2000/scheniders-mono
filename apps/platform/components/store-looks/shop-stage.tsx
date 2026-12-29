"use client";

import { useState, type ReactNode } from "react";
import { ExternalLink, Monitor, Smartphone } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import { BeforeAfter } from "./before-after";
import { LookPoster, ShopNamePoster } from "./look-poster";
import { LookStage } from "./look-stage";
import type { ShopDoor } from "./shop-door";
import { ShopScreen } from "./shop-screen";
import type { Device } from "./stage-places";
import { StageSteps, type StageStep } from "./stage-steps";
import type { ShopPlace, ShopPlaces, ShopWalk } from "./use-shop-walk";

/** A shop that is being looked at. */
export interface StagedShop {
    /** Another id is another shop: it starts from its own poster. */
    id: string;
    /** Null while the shop is being made ready. */
    door: ShopDoor | null;
    /** Up by one each time this same shop is dressed again. */
    fit: number;
    name: string;
    /** What its frame is, for screen readers. */
    title: string;
    /** The look whose pictures are this shop's front page: a preview shop's. */
    pictured: WallLook | null;
    places: ShopPlaces;
    /** Its product page is a service's, to book. */
    booking: boolean;
}

/**
 * A shop on the stage: its real pages on a phone, with a computer beside it,
 * and the buttons to go to its pages, change the screen, or open it whole.
 */
export function ShopStage({ look, shop, walk, before = null, busy = false, scene, over, top, turn }: {
    look: WallLook;
    shop: StagedShop;
    walk: ShopWalk;
    /** The shop as customers see it now, up to a line to drag over the new look. */
    before?: { door: ShopDoor; title: string } | null;
    /** The shop is being dressed again. */
    busy?: boolean;
    scene?: ReactNode;
    /** Over the phone, in the look's own size: something thrown on it. */
    over?: ReactNode;
    top: ReactNode;
    /** The buttons to the look before and after this one. */
    turn: ReactNode;
}) {
    const { t } = useLanguage();
    const [chosen, setDevice] = useState<Device>("phone");
    // The line between before and after is on the phone.
    const device = before ? "phone" : chosen;
    const { door, places } = shop;
    const visit = door && { id: `${shop.id}/${shop.fit}/${walk.count}`, src: door.to(walk.path) };

    const { pictured } = shop;
    const poster = (on: Device) =>
        pictured && walk.path === "/" ? (
            <LookPoster look={pictured} device={on} />
        ) : (
            <ShopNamePoster name={shop.name} note={door ? undefined : t("looks.dressing")} />
        );
    const screen = (on: Device) => (
        <ShopScreen
            key={shop.id}
            visit={visit}
            title={shop.title}
            waiting={poster(on)}
            busy={busy}
            onPage={(shown) => door && walk.at(door.pathOf(shown))}
        />
    );
    const steps: StageStep<ShopPlace>[] = [
        { value: "home", text: t("looks.place.home") },
        ...(places.product ? [{ value: "product" as const, text: shop.booking ? t("looks.place.service") : t("looks.place.product") }] : []),
        ...(places.order && !before ? [{ value: "order" as const, text: t("looks.place.order") }] : []),
    ];

    return (
        <LookStage
            look={look.id}
            device={device}
            phone={(front) =>
                front ? (
                    <BeforeAfter
                        before={before && (
                            <ShopScreen still visit={{ id: walk.path, src: before.door.to(walk.path) }} title={before.title} waiting={<ShopNamePoster name={shop.name} />} />
                        )}
                    >
                        {screen("phone")}
                    </BeforeAfter>
                ) : pictured ? (
                    <LookPoster look={pictured} device="phone" />
                ) : (
                    poster("phone")
                )
            }
            computer={
                device === "computer" || pictured
                    ? (front) => (front ? screen("computer") : (
                        // Behind the phone it is a picture of the front page, whichever page the phone is on.
                        <button type="button" aria-label={t("looks.device.computer")} onClick={() => setDevice("computer")} className="absolute inset-0">
                            {pictured && <LookPoster look={pictured} device="computer" />}
                        </button>
                    ))
                    : null
            }
            beside={
                <>
                    {before && <span className="looks-side" data-side="before">{t("looks.compare.before")}</span>}
                    {before && <span className="looks-side" data-side="after">{t("looks.compare.after")}</span>}
                    {over}
                </>
            }
            scene={scene}
            top={top}
            bottom={
                <>
                    {steps.length > 1 ? <StageSteps label={t("looks.place")} steps={steps} value={walk.place} onPick={walk.go} /> : <span />}
                    <div className="flex items-center gap-2">
                        {turn}
                        {!before && (
                            <StageSteps
                                label={t("looks.device")}
                                steps={[
                                    { value: "phone", text: t("looks.device.phone"), icon: Smartphone },
                                    { value: "computer", text: t("looks.device.computer"), icon: Monitor },
                                ]}
                                value={device}
                                onPick={setDevice}
                                className="looks-roomy"
                            />
                        )}
                        {visit && (
                            <a href={visit.src} target="_blank" aria-label={t("looks.full")} title={t("looks.full")} className="looks-pill looks-roomy">
                                <ExternalLink className="size-5" aria-hidden="true" />
                            </a>
                        )}
                    </div>
                </>
            }
        />
    );
}
