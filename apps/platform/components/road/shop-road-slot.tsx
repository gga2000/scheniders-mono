"use client";

import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useQuietMoment } from "@/components/celebrations/use-quiet-moment";
import { useGoalUi } from "@/components/goals/goal-ui-store";
import { LazyPart } from "@/components/layout/lazy-part";
import { useTenantBrand } from "@/hooks/chat/use-tenant-brand";
import { useShopRoad } from "@/hooks/use-shop-road";
import { newStage, nextStage, stageOf } from "@/lib/goals/shop-road";
import { isTimeForWin, readSeenWins, rememberStage } from "@/lib/goals/wins";
import { toBaghdadDayKey } from "@/lib/order-window";
import { isAdminRole } from "@/lib/permissions";
import { StageChip } from "./stage-chip";

const loadRoad = () => import("./road-dialog").then((m) => m.RoadDialog);
const loadMoment = () => import("./stage-moment").then((m) => m.StageMoment);

/**
 * What the shop has become, beside the greeting on Home, and the way to its
 * whole road. The moment a stage is reached is told here too: once on each
 * device, to the people who manage the shop. Before the first delivery there is
 * nothing to show.
 */
export function ShopRoadSlot() {
    const { role, tenantId } = useAuth();
    const { data: road } = useShopRoad();
    const { name } = useTenantBrand();
    const tellStory = useGoalUi((ui) => ui.tellStory);
    const [openedAt] = useState(() => Date.now());
    const [roadOpen, setRoadOpen] = useState(false);
    const [told, setTold] = useState<number | null>(null);

    const news = road && tenantId && name && isAdminRole(role) ? newStage(road, openedAt) : null;
    const isNews = news !== null && !!tenantId && news > (readSeenWins(tenantId).stage ?? 0);
    useQuietMoment(isNews && told === null, false, () => {
        const now = Date.now();
        if (!tenantId || news === null || !isTimeForWin(now)) return;
        rememberStage(tenantId, news, now);
        setTold(news);
    });

    const stage = road ? stageOf(road) : 0;
    if (!road || stage === 0) return null;
    const shop = name ?? "";
    const story = (close: () => void) => () => {
        close();
        tellStory("stage");
    };
    const closeRoad = () => setRoadOpen(false);
    const closeMoment = () => setTold(null);
    return (
        // All the room left in its row: the chip says as much as fits.
        <div className="@container/room min-w-[52px] flex-1">
            <StageChip stage={stage} next={nextStage(road)} onOpen={() => setRoadOpen(true)} />
            {roadOpen && (
                <LazyPart
                    load={loadRoad} when onFail={closeRoad}
                    props={{ road, name: shop, today: toBaghdadDayKey(new Date(openedAt)) ?? "", onStory: story(closeRoad), onClose: closeRoad }}
                />
            )}
            {told !== null && (
                <LazyPart load={loadMoment} when silent props={{ stage: told, name: shop, next: nextStage(road), onStory: story(closeMoment), onClose: closeMoment }} />
            )}
        </div>
    );
}
