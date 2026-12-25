import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";

/** What a shop has become, from its delivered orders, as get_shop_road answers it. */
export const shopRoadSchema = z.object({
    /** Delivered orders so far. Returns lower it; a stage once reached stays. */
    delivered: z.number().int().nonnegative(),
    /** From the stall to the head of the merchants. */
    stages: z
        .array(
            z.object({
                /** The delivered order that starts it. */
                at: z.number().int().positive(),
                /** When that order was delivered; null while the stage is ahead. */
                reached_at: z.string().nullable(),
                /** When Fermi first saw it. */
                noticed_at: z.string().nullable(),
            }),
        )
        .length(7),
});
export type ShopRoad = z.infer<typeof shopRoadSchema>;

export const shopRoadKey = (tenantId: string | null) => ["shop-road", tenantId] as const;

export async function readShopRoad(client: SupabaseClient, tenantId: string): Promise<ShopRoad> {
    const { data, error } = await client.rpc("get_shop_road", { p_tenant_id: tenantId });
    if (error) throw error;
    return shopRoadSchema.parse(data);
}

/** The stage a shop stands on, 1 to 7; 0 before its first delivery. */
export const stageOf = (road: ShopRoad): number => road.stages.filter((stage) => stage.reached_at !== null).length;

/** The stage ahead, and the deliveries still missing to it; null at the last one. */
export function nextStage(road: ShopRoad): { stage: number; left: number } | null {
    const stage = stageOf(road) + 1;
    const next = road.stages.at(stage - 1);
    return next && stage <= road.stages.length ? { stage, left: Math.max(1, next.at - road.delivered) } : null;
}

/** How much of the way to the next stage is behind the shop, from 0 to 1. */
export function wayToNext(road: ShopRoad): number {
    const stage = stageOf(road);
    const from = road.stages[stage - 1]?.at ?? 0;
    const to = road.stages[stage]?.at;
    return to === undefined ? 1 : Math.min(1, Math.max(0, (road.delivered - from) / (to - from)));
}

/** A new stage is told for this long. A device signed in later does not get old news. */
const NEWS_FOR_MS = 7 * 86_400_000;

/**
 * The stage worth telling now: the one the shop stands on, while it is new to
 * Fermi. A shop that was already far along is told of that one alone, not of
 * every stage it once passed.
 */
export function newStage(road: ShopRoad, now: number): number | null {
    const stage = stageOf(road);
    const noticed = road.stages[stage - 1]?.noticed_at;
    return noticed && now - Date.parse(noticed) < NEWS_FOR_MS ? stage : null;
}
