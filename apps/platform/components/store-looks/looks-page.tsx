"use client";

import "./looks.css";
import { useState } from "react";
import { balooArabic, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { useAuth } from "@/components/auth/auth-provider";
import { LazyPart, warmPart } from "@/components/layout/lazy-part";
import { PlanLockedRow } from "@/components/plans/plan-gate";
import { ReadFailed } from "@/components/ui/read-failed";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useStorefrontUrlState } from "@/hooks/use-storefront-url";
import { useBusinessTypes, useTenant } from "@/hooks/use-tenant";
import { toast } from "@/hooks/use-toast";
import { WALL_LOOKS, wallLook, type WallLook } from "@/lib/look-shops/wall-looks";
import { quietUrl } from "@/lib/storefront-url";
import { cn } from "@/lib/utils";
import { AskForChange } from "./ask-for-change";
import { CurrentLook } from "./current-look";
import { closeLook, openLook, turnToLook, useLookAddress } from "./look-address";
import { LookFilters } from "./look-filters";
import { LookGrid } from "./look-grid";
import { useLookShelf } from "./look-shelf";
import { NowPhone } from "./now-phone";
import { keyedDoor } from "./shop-door";
import { useLookRefusal } from "./use-look-refusal";
import { useLookBack, useShopLooks } from "./use-store-looks";

const loadViewer = () => import("./look-viewer").then((m) => m.LookViewer);

/** «شكل متجرك»: the shop as it is now beside a wall of every look, each one a
 *  whole shop to open, try on, and choose (Ali's pick A, 25 Dec 2026). */
export function LooksPage() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const refuse = useLookRefusal();
    const { role } = useAuth();
    const { data: tenant } = useTenant();
    const sells = useBusinessTypes();
    const reading = useShopLooks();
    const shop = reading.data ?? null;
    const allLooks = usePlanFeature("store.looks").allowed;
    // On a plan that opens one look, that one leads the wall. Otherwise the
    // shop's trades alone set the order, so no picture moves once it is read.
    const shelf = useLookShelf(shop?.trades ?? sells, allLooks ? null : (shop?.free_look ?? null));
    const address = useLookAddress();
    const store = useStorefrontUrlState(tenant?.slug ?? "", tenant?.id ?? null);
    const goBack = useLookBack();
    /** After a change: a link that opens the shop fresh, past the copy its server still keeps. */
    const [freshUrl, setFreshUrl] = useState<string | null>(null);

    const shopName = tenant?.business_name ?? "";
    const found = tenant && store.resolved ? store.url : null;
    const frameUrl = freshUrl ? keyedDoor(freshUrl).to("/?sb_quiet=1") : found && quietUrl(found);
    const opened = wallLook(address.look);
    const isLocked = (look: WallLook) => shop !== null && !allLooks && look.id !== shop.free_look && look.id !== shop.status.look;

    const back = () =>
        goBack.mutate(undefined, {
            onSuccess: ({ store_url }) => {
                if (store_url) setFreshUrl(store_url);
                toast({ title: t("looks.back.done"), description: t("looks.back.body"), variant: "success" });
                if (address.look) closeLook();
            },
            onError: refuse,
        });

    return (
        <div className={cn("looks mx-auto w-full max-w-[1800px] px-4 py-6 sm:px-6", balooArabic.variable)}>
            <div className="looks-sheet">
                <aside aria-label={t("looks.now")} className="looks-now">
                    <div className="flex flex-col gap-3.5 p-6 lg:sticky lg:top-[88px] lg:h-[min(780px,calc(100dvh-176px))]">
                        {shop ? (
                            <CurrentLook shop={shop} shopName={shopName} frameUrl={frameUrl} visitUrl={freshUrl ?? found} goingBack={goBack.isPending} onBack={back} />
                        ) : reading.isError ? (
                            <ReadFailed onRetry={() => void reading.refetch()} className="my-auto" />
                        ) : (
                            <>
                                <p className="text-[15px] text-white/80">{t("looks.now")}</p>
                                {/* The team sees the shop as customers do; an admin's is still being read. */}
                                <NowPhone url={role && role !== "admin" ? frameUrl : null} name={shopName} title={t("looks.now.frame")} />
                            </>
                        )}
                    </div>
                </aside>
                <div className="min-w-0 p-5 sm:p-7 sm:pb-10">
                    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
                        <div>
                            <h1 dir={dir} className={cn(FERMI_DISPLAY, "text-left text-[34px] font-extrabold leading-[1.1]")}>{t("looks.title")}</h1>
                            <p dir={dir} className="mt-1 text-left text-(--looks-soft)">{t("looks.subtitle")}</p>
                        </div>
                        {role === "admin" && <AskForChange className="max-sm:w-full" />}
                    </div>
                    {shop && !allLooks && <PlanLockedRow feature="store.looks" body={t("gate.store.looks.row", { total: WALL_LOOKS.length })} className="mt-4 max-w-xl" />}
                    <div className="mb-5 mt-4">
                        <LookFilters shelf={shelf} />
                    </div>
                    <LookGrid
                        shelf={shelf}
                        tagOf={(look) => (look.id === shop?.status.look ? "now" : look.id === shop?.status.waiting ? "waiting" : null)}
                        isLocked={isLocked}
                        // The look the shop has opens on the shop itself.
                        onOpen={(look) => openLook(look.id, look.id === shop?.status.look)}
                        onNear={() => warmPart(loadViewer)}
                    />
                </div>
            </div>
            {opened && (
                <LazyPart
                    load={loadViewer}
                    when
                    onFail={closeLook}
                    props={{
                        look: opened,
                        looks: shelf.looks,
                        suits: shelf.suits(opened),
                        shop,
                        shopName,
                        liveUrl: shop?.status.open ? found : null,
                        locked: isLocked(opened),
                        mine: address.mine,
                        goingBack: goBack.isPending,
                        onTurn: (look, mine) => turnToLook(look.id, mine),
                        onClose: closeLook,
                        onBack: back,
                        onChanged: (url) => url && setFreshUrl(url),
                    }}
                />
            )}
        </div>
    );
}
