"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@scheniders/ui/dialog";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { useAuth } from "@/components/auth/auth-provider";
import { NUMBER_FACE } from "@/components/goals/number-face";
import { useTenantBrand } from "@/hooks/chat/use-tenant-brand";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useShopDay } from "@/hooks/use-shop-day";
import { useShopRecords } from "@/hooks/use-shop-records";
import { useShopRoad } from "@/hooks/use-shop-road";
import { useStoryProduct } from "@/hooks/use-story-product";
import { useTenant } from "@/hooks/use-tenant";
import { useStorefrontUrlState } from "@/hooks/use-storefront-url";
import { loadStoryPhoto } from "@/lib/draw-story";
import { hasRecords, liveRecords } from "@/lib/goals/records";
import { stageOf } from "@/lib/goals/shop-road";
import { storyFacts, type StoryFactId } from "@/lib/goals/story-facts";
import { cn, formatCount } from "@/lib/utils";
import { StoryLooks, type StoryPictures } from "./story-looks";

/** The pictures the stories are drawn from; each is left out where it cannot be read. */
function useStoryPictures(logo: string | null, photo: string | null, stage: number, ready: boolean) {
    return useQuery({
        queryKey: ["story-pictures", logo, photo, stage],
        queryFn: async (): Promise<StoryPictures> => {
            const [logoImage, photoImage, shop] = await Promise.all([
                logo && loadStoryPhoto(logo),
                photo && loadStoryPhoto(photo),
                stage > 0 ? loadStoryPhoto(`/icons/stages/${stage}.svg`) : null,
            ]);
            return { logo: logoImage || null, photo: photoImage || null, stage: shop && { number: stage, picture: shop } };
        },
        enabled: ready,
        staleTime: Infinity,
    });
}

/** A win as a picture for the merchant's own story: one of the shop's numbers in three looks. Nothing is posted from here. */
export function StoryWindow({ first, onClose }: { first: StoryFactId; onClose: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { tenantId } = useAuth();
    const { data: day } = useShopDay();
    const { data: records } = useShopRecords();
    const { data: road, isPending: roadPending } = useShopRoad();
    const { data: product, isPending: productPending } = useStoryProduct(tenantId);
    const { data: tenant } = useTenant();
    const { name, logoUrl } = useTenantBrand();
    const { url, resolved } = useStorefrontUrlState(tenant?.slug ?? "", tenant?.id ?? null);
    const stage = road ? stageOf(road) : 0;
    const { data: pictures } = useStoryPictures(logoUrl, product?.image_url ?? null, stage, !roadPending && !productPending);

    const facts = storyFacts(day && records && hasRecords(records) ? liveRecords(records, day) : null, road ?? null);
    const [picked, setPicked] = useState<StoryFactId>(first);
    const fact = facts.find(({ id }) => id === picked) ?? facts[0];

    const about = fact && {
        title: fact.id === "stage" ? t("story.stage.title", { stage: t(`road.stage.${stage}`) }) : null,
        number: formatCount(fact.number),
        words: t(`story.${fact.id}`, { count: fact.number }),
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent data-testid="story-window" className={cn("own-colours md:max-w-[900px]", balooArabic.variable, balooDigits.variable)}>
                <div className="pr-10 text-left" dir={dir}>
                    <DialogTitle className={cn("text-[34px] font-bold leading-tight text-foreground", NUMBER_FACE)}>{t("story.make")}</DialogTitle>
                    <DialogDescription className="text-[15px] text-muted">{t("story.about")}</DialogDescription>
                </div>
                {facts.length > 1 && (
                    <div role="group" aria-label={t("story.which")} className="mt-4 flex flex-wrap gap-2">
                        {facts.map(({ id, number: n }) => (
                            <button
                                key={id}
                                type="button"
                                aria-pressed={id === fact?.id}
                                onClick={() => setPicked(id)}
                                data-testid={`story-fact-${id}`}
                                className={cn(
                                    "inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d91f36]",
                                    id === fact?.id ? "bg-[#1d1715] text-white dark:bg-primary dark:text-primary-foreground" : "bg-[var(--background)] text-foreground hover:bg-[var(--card-border)]",
                                )}
                            >
                                <span dir={dir}>{id === "stage" ? t(`road.stage.${stage}`) : t(`records.${id}`)}</span>
                                <span className={cn("text-[18px] font-bold", NUMBER_FACE)}>{formatCount(n)}</span>
                            </button>
                        ))}
                    </div>
                )}
                <StoryLooks
                    {...(about ?? { title: null, number: "", words: "" })}
                    shop={name ?? ""}
                    address={resolved && url ? url.replace(/^https?:\/\//, "") : ""}
                    pictures={about && pictures}
                />
            </DialogContent>
        </Dialog>
    );
}
