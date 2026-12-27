"use client";

// =====================================================================
// GuideLookStep — the look card, right after the logo
// =====================================================================
// Ali's vote, 25 Dec 2026 ("the templates should be stable, maybe we suggest
// for him different templates and say we can customize it for him if he like
// a certain color or look"): three whole looks for what the shop sells
// (lib/merchant-guide/look-card.ts), each one as it was drawn. A tap opens
// it as a whole preview shop in the wall's own window (look-picker.tsx), and
// «اختار هذا الشكل» there puts it on the shop. The shop never opened yet, so
// the look goes to the draft and customers see it when the shop opens. Beside
// the three, a fourth tile as big as they are opens the whole wall (Ali, 25
// Dec: "make it more prominent that there are more templates"). Under them,
// the wall's line: a colour or a change in a look, we arrange it.
//
// Downloaded only when the card is due (merchant-guide.tsx). The wall's
// window is a dialog of its own: this card steps aside while it is open,
// and while the help chat is.
// =====================================================================

import "@/components/store-looks/looks.css";
import { useQueryClient } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { ArrowRight, ChevronLeft } from "lucide-react";
import { balooArabic, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { LazyPart, warmPart } from "@/components/layout/lazy-part";
import { AskForChange } from "@/components/store-looks/ask-for-change";
import { closeLook, openLook, turnToLook, useLookAddress } from "@/components/store-looks/look-address";
import type { LookTag } from "@/components/store-looks/look-card";
import { useLookRefusal } from "@/components/store-looks/use-look-refusal";
import { useSay } from "@/components/store-looks/use-say";
import { useChangeLook, useShopLooks } from "@/components/store-looks/use-store-looks";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { businessTypesOf } from "@/lib/business-types";
import { suitsShop, WALL_LOOKS, wallLook, type WallLook } from "@/lib/look-shops/wall-looks";
import { LOOK_CARD_COUNT, lookCardLooks, moreLookPictures } from "@/lib/merchant-guide/look-card";
import { cn } from "@/lib/utils";
import { useSupportStore } from "@/store/use-support-store";
import { GuideLookTile } from "./guide-look-tile";
import { GuideMoment } from "./guide-moment";
import { GuideMoreLooks } from "./guide-more-looks";
import { guideShopKey } from "./use-merchant-guide-data";

const loadPicker = () => import("@/components/store-looks/look-picker").then((m) => m.LookPicker);

const TITLE_ID = "merchant-guide-look-title";
/** The looks, the line under them and the buttons share one width, as drawn. */
const COLUMN = "mx-auto w-full max-w-[960px]";

export function GuideLookStep({ tenantId, onBack, onDone }: {
    tenantId: string;
    onBack: () => void;
    /** The card is behind them: a look picked, or the shop's own one kept. */
    onDone: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const say = useSay();
    const queryClient = useQueryClient();
    const { resolvedTheme } = useTheme();
    const looksQ = useShopLooks();
    const change = useChangeLook();
    const refuse = useLookRefusal();
    const allLooks = usePlanFeature("store.looks").allowed;
    const opened = wallLook(useLookAddress().look);
    const chatOpen = useSupportStore((s) => s.isOpen);

    const shop = looksQ.data;
    const trades = shop?.trades ?? [];
    const free = shop?.free_look ?? null;
    const three = shop ? lookCardLooks(trades, free) : [];
    // Start keeps one look, the one recommended for the trade (plans phase 2, round 4).
    const isLocked = (look: WallLook) => !allLooks && look.id !== free;
    const tagOf = (look: WallLook): LookTag | null =>
        look.id === shop?.status.waiting ? "waiting" : look.id === shop?.status.look ? "now" : null;
    const putting = change.isPending ? change.variables.look : null;
    // The shop's own look, when it is not one of the three: «التالي» keeps it.
    const kept = wallLook(shop?.status.waiting ?? shop?.status.look);
    const keptAside = kept && !three.some((look) => look.id === kept.id) ? kept : null;
    const mainTrade = trades[0] && trades[0] !== "other" ? businessTypesOf([trades[0]])[0] : undefined;

    const pick = (look: WallLook): void => {
        closeLook();
        if (look.id === (shop?.status.waiting ?? shop?.status.look)) return;
        change.mutate(
            { look: look.id, how: "draft" },
            {
                // The guide reads the shop again: its name and logo went into the new look with it.
                onSuccess: () => void queryClient.invalidateQueries({ queryKey: guideShopKey(tenantId) }),
                onError: refuse,
            },
        );
    };

    if (chatOpen) return null;
    if (opened) {
        return (
            <LazyPart
                load={loadPicker}
                when
                onFail={closeLook}
                props={{
                    look: opened,
                    looks: three.some((look) => look.id === opened.id) ? three : [opened],
                    suits: opened.id === free || suitsShop(opened, trades),
                    locked: isLocked(opened),
                    onTurn: (look: WallLook) => turnToLook(look.id, false),
                    onClose: closeLook,
                    onPick: pick,
                }}
            />
        );
    }

    return (
        <GuideMoment labelledBy={TITLE_ID} testId="merchant-guide-look" dark={resolvedTheme === "dark"}>
            <div
                className={cn(
                    "looks",
                    balooArabic.variable,
                    "grid min-h-full gap-y-5 bg-(--looks-card) px-5 pb-6 pt-7 md:h-full md:grid-rows-[auto_minmax(0,1fr)_auto_auto] md:px-10",
                )}
            >
                <header className="text-center">
                    <h2 id={TITLE_ID} dir={dir} className={cn(FERMI_DISPLAY, "text-[clamp(28px,3vw,38px)] font-extrabold leading-tight")}>
                        {t("guide.look.title")}
                    </h2>
                    <p dir={dir} className="mt-1 min-h-[1.5em] text-[17px] text-(--looks-soft)">
                        {shop && (mainTrade ? t("guide.look.forTrade", { trade: say(mainTrade.label_i18n) }) : t("guide.look.forAny"))}
                    </p>
                </header>

                <div className={cn(COLUMN, "grid min-h-0 grid-cols-2 gap-3 sm:gap-5 md:h-full md:grid-cols-4 md:grid-rows-[minmax(0,1fr)] md:gap-6")}>
                    {looksQ.isError ? (
                        <div className="col-span-full grid place-content-center justify-items-center gap-4 rounded-[22px] bg-(--looks-sand) p-6 text-center" data-testid="merchant-guide-look-failed">
                            <p dir={dir} className="text-[17px] font-semibold">{t("common.loadFailedTitle")}</p>
                            <button type="button" onClick={() => void looksQ.refetch()} className="looks-write">
                                <span dir={dir}>{t("orders.ui.tryAgain")}</span>
                            </button>
                        </div>
                    ) : shop ? (
                        <>
                            {three.map((look) => (
                                <GuideLookTile
                                    key={look.id}
                                    look={look}
                                    tag={tagOf(look)}
                                    locked={isLocked(look)}
                                    putting={putting === look.id}
                                    onOpen={(open) => openLook(open.id, false)}
                                    onNear={() => warmPart(loadPicker)}
                                />
                            ))}
                            <GuideMoreLooks looks={moreLookPictures(trades, three)} count={WALL_LOOKS.length - three.length} />
                        </>
                    ) : (
                        Array.from({ length: LOOK_CARD_COUNT + 1 }, (_, i) => (
                            <div key={i} className="flex min-h-0 flex-col" aria-hidden="true">
                                <span className="block aspect-[560/760] animate-pulse rounded-[22px] bg-(--looks-sand) md:aspect-auto md:min-h-0 md:flex-1" />
                                <span className="mx-auto mt-3.5 block h-4 w-20 rounded-full bg-(--looks-sand)" />
                            </div>
                        ))
                    )}
                </div>

                <AskForChange className={COLUMN} />

                <footer className={cn(COLUMN, "flex flex-wrap items-center gap-3")}>
                    <button type="button" onClick={onBack} data-testid="merchant-guide-look-back" className="looks-quiet gap-1 ps-3">
                        <ChevronLeft className="size-4" aria-hidden="true" />
                        <span dir={dir}>{t("guide.back")}</span>
                    </button>
                    <div className="ms-auto flex items-center gap-4">
                        {keptAside && (
                            <span dir={dir} className="text-[15px] text-(--looks-soft)" data-testid="merchant-guide-look-kept">
                                {t("guide.look.kept", { name: say(keptAside.name_i18n) })}
                            </span>
                        )}
                        <button
                            type="button"
                            onClick={onDone}
                            disabled={change.isPending}
                            data-testid="merchant-guide-look-next"
                            className="looks-go"
                        >
                            <span dir={dir}>{t("guide.next")}</span>
                            <ArrowRight className="size-5" aria-hidden="true" />
                        </button>
                    </div>
                </footer>
            </div>
        </GuideMoment>
    );
}
