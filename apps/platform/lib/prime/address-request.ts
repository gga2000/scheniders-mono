import { randomBytes } from "node:crypto";
import { z } from "zod";
import { env } from "@/lib/env";
import { buildStorefrontUrl, pickPrimaryDomain } from "@/lib/storefront-url";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import { PRIME_ADDRESS_LINK_DAYS, type PrimeAddressAnswer } from "@/lib/prime/address-answer";

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

const DAY_MS = 86_400_000;
/** Answers older than this belong to parcels long gone. */
const ANSWER_DAYS = 30;

const askedSchema = z.object({ token: z.string(), expires_at: z.string(), answered_at: z.string().nullable() });

const answerSchema = z
    .object({ order_id: z.string(), address: z.string(), lat: z.number().nullable(), lng: z.number().nullable(), answered_at: z.string() })
    .transform((row): PrimeAddressAnswer => ({ orderId: row.order_id, address: row.address, lat: row.lat, lng: row.lng, answeredAt: row.answered_at }));

/**
 * The link that lets one order's customer write the right address
 * (apps/storefront /address/<token>). A link the customer has not answered yet
 * is reused, so the one already in the chat keeps working; after an answer a
 * new question gets a new link. Null when the order is not this store's.
 */
export async function createPrimeAddressLink(db: ServiceDb, tenantId: string, orderId: string, userId: string, host: string, now: number): Promise<string | null> {
    const [order, asked, tenant, domains] = await Promise.all([
        db.from("orders").select("id").eq("id", orderId).eq("tenant_id", tenantId).is("deleted_at", null).maybeSingle(),
        db.from("order_address_requests").select("token, expires_at, answered_at").eq("order_id", orderId).eq("tenant_id", tenantId).maybeSingle(),
        db.from("tenants").select("slug").eq("id", tenantId).single(),
        db.from("tenant_domains").select("domain, created_at").eq("tenant_id", tenantId).eq("verified", true),
    ]);
    for (const read of [order, asked, tenant, domains]) if (read.error) throw new Error(read.error.message);
    if (!order.data) return null;

    const before = asked.data ? askedSchema.parse(asked.data) : null;
    const open = before !== null && before.answered_at === null && Date.parse(before.expires_at) > now + DAY_MS;
    const token = open ? before.token : randomBytes(24).toString("base64url");
    if (!open) {
        const { error } = await db.from("order_address_requests").upsert(
            {
                order_id: orderId,
                tenant_id: tenantId,
                token,
                requested_by: userId,
                requested_at: new Date(now).toISOString(),
                expires_at: new Date(now + PRIME_ADDRESS_LINK_DAYS * DAY_MS).toISOString(),
                address: null,
                lat: null,
                lng: null,
                answered_at: null,
            },
            { onConflict: "order_id" },
        );
        if (error) throw new Error(error.message);
    }
    const { slug } = z.object({ slug: z.string() }).parse(tenant.data);
    const store = buildStorefrontUrl({ slug, customDomain: pickPrimaryDomain(domains.data ?? []), rootDomain: env.NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN, hostname: host });
    return `${store.replace(/\/$/, "")}/address/${token}`;
}

/** The addresses this store's customers sent back lately. */
export async function loadPrimeAddressAnswers(db: ServiceDb, tenantId: string, now: number): Promise<PrimeAddressAnswer[]> {
    const { data, error } = await db
        .from("order_address_requests")
        .select("order_id, address, lat, lng, answered_at")
        .eq("tenant_id", tenantId)
        .gte("answered_at", new Date(now - ANSWER_DAYS * DAY_MS).toISOString())
        .order("answered_at", { ascending: false })
        .limit(200);
    if (error) throw new Error(error.message);
    return z.array(answerSchema).parse(data);
}
