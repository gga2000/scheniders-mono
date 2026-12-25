"use client";

import { ImageDown, X } from "lucide-react";
import { Dialog, DialogClose, DialogDescription, DialogTitle, DialogWindowContent } from "@scheniders/ui/dialog";
import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { NUMBER_FACE } from "@/components/goals/number-face";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { dateWords } from "@/lib/goals/day-words";
import { layoutRoad, ROAD_H, ROAD_W } from "@/lib/goals/road-layout";
import { nextStage, stageOf, wayToNext, type ShopRoad } from "@/lib/goals/shop-road";
import { toBaghdadDayKey } from "@/lib/order-window";
import { cn, formatCount } from "@/lib/utils";
import { StageShopArt } from "./stage-shop";
import "./road.css";

const { sky, hill, line, mark } = HILL_TONES.red;
const RISE_APART_MS = 70;

/** The whole road of a shop: what it has passed with its dates, where it stands, and what is ahead in shadow. */
export function RoadDialog({ road, name, today, onStory, onClose }: {
    road: ShopRoad;
    /** The shop's name, for its signs. */
    name: string;
    /** The Baghdad day it is, for the dates. */
    today: string;
    onStory: () => void;
    onClose: () => void;
}) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const stage = stageOf(road);
    const next = nextStage(road);
    const { shops, line: ridge, now } = layoutRoad(stage, wayToNext(road));
    const word = { textAnchor: "middle", style: { unicodeBidi: "plaintext" } } as const;

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogWindowContent
                data-testid="road-dialog"
                onOpenAutoFocus={(e) => {
                    e.preventDefault();
                    if (e.currentTarget instanceof HTMLElement) e.currentTarget.focus({ preventScroll: true });
                }}
                className={cn(
                    "left-1/2 top-1/2 w-[min(1160px,calc(100vw-48px))] -translate-x-1/2 -translate-y-1/2 rounded-[28px]! text-white outline-none!",
                    balooArabic.variable, balooDigits.variable,
                )}
                style={{ background: `linear-gradient(to top, ${hill} 12px, ${sky} 12px)` }}
            >
                <div dir={dir} className="z-10 px-10 pt-8 text-left lg:absolute lg:left-0 lg:top-0 lg:max-w-[46%]">
                    <DialogTitle className={cn("text-[44px] font-bold leading-tight text-white", NUMBER_FACE)}>{t("road.title")}</DialogTitle>
                    <DialogDescription className="text-[17px] font-medium text-white">
                        {t("road.delivered", { count: road.delivered })}
                        {next && <span className="block">{t("road.next", { count: next.left, stage: t(`road.stage.${next.stage}`) })}</span>}
                    </DialogDescription>
                    <button
                        type="button"
                        onClick={onStory}
                        data-testid="road-story"
                        className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[15px] font-bold text-[#1d1715] hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                        <ImageDown className="size-[18px]" aria-hidden="true" />
                        {t("story.make")}
                    </button>
                </div>
                {/* Where the window is too narrow for the names under the shops, the road runs on sideways. */}
                <div className="overflow-x-auto overflow-y-hidden">
                    <svg viewBox={`0 0 ${ROAD_W} ${ROAD_H}`} className="block w-full min-w-[960px]" role="img" aria-label={t("road.title")}>
                        {shops.map((shop, i) => (
                            <g
                                key={i}
                                transform={`translate(${shop.x - 130 * shop.scale} ${shop.y - 280 * shop.scale}) scale(${shop.scale})`}
                                // Ahead of the shop: a shadow of what it will be.
                                style={i >= stage ? { filter: "brightness(0)", opacity: 0.3 } : undefined}
                            >
                                <g className="stage-rise" style={{ animationDelay: `${120 + i * RISE_APART_MS}ms` }}>
                                    <StageShopArt stage={i + 1} name={name} />
                                </g>
                            </g>
                        ))}
                        <path d={`${ridge}V${ROAD_H + 2}H0Z`} fill={hill} />
                        <path d={ridge} fill="none" stroke={line} strokeWidth={4} />
                        {shops.map((shop, i) => {
                            const { at, reached_at } = road.stages[i];
                            const day = toBaghdadDayKey(reached_at);
                            const about = day ? dateWords(language, day, today) : next?.stage === i + 1 ? t("road.left", { count: next.left }) : "";
                            return (
                                <g key={i} fill={i === stage - 1 ? mark : line} opacity={i > stage ? 0.75 : 1}>
                                    <text x={shop.x} y={shop.y + 34} fontSize={24} fontWeight={700} className={NUMBER_FACE} {...word}>{t(`road.stage.${i + 1}`)}</text>
                                    <text x={shop.x} y={shop.y + 59} fontSize={20} fontWeight={700} className={NUMBER_FACE} {...word}>{formatCount(at)}</text>
                                    <text x={shop.x} y={shop.y + 80} fontSize={13} fontWeight={600} fill={line} {...word}>{about}</text>
                                </g>
                            );
                        })}
                        {now && (
                            <g className="animate-pop-in" style={{ transformOrigin: `${now.x}px ${now.y}px`, animationDelay: `${300 + shops.length * RISE_APART_MS}ms`, animationFillMode: "backwards" }}>
                                <circle cx={now.x} cy={now.y} r={11} fill={mark} stroke={hill} strokeWidth={4} />
                                <text x={now.over} y={now.top - 40} fontSize={34} fontWeight={700} fill={mark} className={NUMBER_FACE} {...word}>{formatCount(road.delivered)}</text>
                                <text x={now.over} y={now.top - 20} fontSize={14} fontWeight={600} fill={line} {...word}>{t("road.now")}</text>
                            </g>
                        )}
                    </svg>
                </div>
                <DialogClose
                    aria-label={t("wins.close")}
                    className="absolute right-4 top-4 z-10 grid size-10 place-items-center rounded-full bg-black/15 hover:bg-black/30 focus-visible:outline-2 focus-visible:outline-white"
                >
                    <X className="size-5" aria-hidden="true" />
                </DialogClose>
            </DialogWindowContent>
        </Dialog>
    );
}
