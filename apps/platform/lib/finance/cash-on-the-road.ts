import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

const CountAmountSchema = z.object({ count: z.number().int().nonnegative(), amount: z.number() });

const RoadParcelSchema = z.object({
    // Not z.uuid(): 259 live order ids (imports from before gen_random_uuid) are
    // not RFC 4122 shaped, and one of them on the road would fail the whole read.
    id: z.string().min(1),
    /** The cash still to collect on it: its price, or 0 when the customer paid up front. */
    amount: z.number(),
    /** When it last really moved into in_transit (else its updated_at): its age on the road. */
    since: z.string(),
});

/**
 * get_cash_on_the_road()'s answer: the shop's parcels on the road now and
 * what they add up to. One rule in SQL (migration 20261129211559), read by
 * Advanced Finances and by the Finances strip, so the two pages show one figure.
 */
export const CashOnTheRoadSchema = z.object({
    in_transit: CountAmountSchema,
    /** On the road 15 days or more (lib/orders/stuck-in-transit's line). */
    stuck: CountAmountSchema,
    parcels: z.array(RoadParcelSchema),
    /**
     * Parcels Prime delivered and has not paid the shop for yet: off the road,
     * with what Prime collected on them and its fee (finance_summary_core's
     * cash.prime_held, the same rule).
     */
    prime_held: z.object({ parcels: z.number().int().nonnegative(), collected: z.number(), fee: z.number() }),
});

export type CashOnTheRoad = z.infer<typeof CashOnTheRoadSchema>;
export type RoadParcel = z.infer<typeof RoadParcelSchema>;
export type PrimeHeld = CashOnTheRoad["prime_held"];

/**
 * The shop's money on the road now, read as the client's user. The database
 * gate lets in only a member who may see the shop's finances, and none while
 * its bill is unpaid.
 */
export async function readCashOnTheRoad(client: SupabaseClient, tenantId: string): Promise<CashOnTheRoad> {
    const { data, error } = await client.rpc("get_cash_on_the_road", { _tenant_id: tenantId });
    if (error) throw error;
    return CashOnTheRoadSchema.parse(data);
}

/** The parcels by order id, for the readers that walk the orders themselves. */
export function parcelsById(parcels: readonly RoadParcel[]): ReadonlyMap<string, RoadParcel> {
    return new Map(parcels.map((p) => [p.id, p]));
}
