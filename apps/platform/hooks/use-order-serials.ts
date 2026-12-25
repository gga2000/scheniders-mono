"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { ORDER_SERIAL_COLUMNS, readOrderSerials, serialKey, type OrderSerial } from "@/lib/serials/serials";

export const SERIAL_PRODUCTS_KEY = ["serial-products"] as const;
const ORDER_SERIALS_KEY = ["order-serials"] as const;

const NONE: ReadonlySet<string> = new Set();

const serialProductSchema = z.array(z.object({ id: z.string(), check_by: z.string().nullable() }));

interface SerialProducts {
    tracked: ReadonlySet<string>;
    /** Those of them whose number is the code of the Fermi sticker on the piece («فحص القطعة الأصلية»). */
    stickers: ReadonlySet<string>;
    ready: boolean;
}

/**
 * The shop's products that take a serial number per piece. Empty for almost
 * every shop, and everything about serials stays off the screen then.
 */
export function useSerialProducts(enabled = true): SerialProducts {
    const { tenantId } = useAuth();
    const query = useQuery({
        queryKey: [...SERIAL_PRODUCTS_KEY, tenantId],
        enabled: enabled && tenantId !== null,
        staleTime: 5 * 60_000,
        queryFn: async () => {
            if (!tenantId) return [];
            const { data, error } = await supabase.from("products").select("id, check_by").eq("tenant_id", tenantId).eq("track_serials", true).limit(1000);
            if (error) throw error;
            return serialProductSchema.parse(data);
        },
    });
    const { tracked, stickers } = useMemo(() => {
        if (!query.data?.length) return { tracked: NONE, stickers: NONE };
        return { tracked: new Set(query.data.map((row) => row.id)), stickers: new Set(query.data.filter((row) => row.check_by === "sticker").map((row) => row.id)) };
    }, [query.data]);
    return { tracked, stickers, ready: query.data !== undefined };
}

/** The numbers written on one order, oldest first. */
export async function fetchOrderSerials(tenantId: string, orderId: string): Promise<OrderSerial[]> {
    const { data, error } = await supabase
        .from("order_serials")
        .select(ORDER_SERIAL_COLUMNS)
        .eq("tenant_id", tenantId)
        .eq("order_id", orderId)
        .order("added_at")
        .order("serial");
    if (error) throw error;
    return readOrderSerials(data);
}

/** The order a return's pieces went out on; returns made before the lines were kept came from the first sale. */
async function pieceSource(tenantId: string, returnId: string, firstSale: string): Promise<string> {
    const { data, error } = await supabase
        .from("after_sale_items")
        .select("original_order_id")
        .eq("tenant_id", tenantId)
        .eq("order_id", returnId)
        .eq("direction", "back")
        .limit(1);
    if (error) throw error;
    return (data?.[0] as { original_order_id: string } | undefined)?.original_order_id ?? firstSale;
}

/**
 * The numbers of an order as a screen shows them. A return made from another
 * order carries no numbers of its own: it reads the ones that went out on the
 * original, which are the pieces that should come back. Its lines name that
 * original: for a swapped piece it is the swap, not the first sale.
 */
export function useOrderSerials(order: { id: string; is_return?: boolean | null; original_order_id?: string | null }) {
    const { tenantId } = useAuth();
    const firstSale = order.is_return ? order.original_order_id ?? null : null;
    return useQuery({
        queryKey: [...ORDER_SERIALS_KEY, tenantId, order.id, firstSale],
        enabled: tenantId !== null,
        staleTime: 30_000,
        queryFn: async () => {
            if (!tenantId) return [];
            return fetchOrderSerials(tenantId, firstSale ? await pieceSource(tenantId, order.id, firstSale) : order.id);
        },
    });
}

/** One order line and the numbers its pieces carry. */
export interface LineSerialsWrite {
    productId: string;
    variantId: string | null;
    serials: readonly string[];
}

/** Another order this number went out on and has not come back from. */
export interface SerialElsewhere {
    orderId: string;
    customerName: string;
}

// The piece is still with that customer, or on its way to them.
const STILL_OUT = ["confirmed", "in_transit", "delivered", "completed"];

const elsewhereSchema = z.array(z.object({ orders: z.object({ order_id: z.string(), customer_name: z.string().nullable() }) }));

export interface SerialActions {
    /** Replaces one line's numbers. */
    save: (orderId: string, line: LineSerialsWrite) => Promise<void>;
    /** The order that already sent this piece out, when there is one. */
    findElsewhere: (serial: string, orderId: string) => Promise<SerialElsewhere | null>;
    /** The product a sticker was printed for; null when the code is not one of the shop's stickers. */
    stickerProduct: (code: string) => Promise<string | null>;
}

export function useSerialActions(): SerialActions {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const save = useCallback<SerialActions["save"]>(
        async (orderId, line) => {
            if (!tenantId) throw new Error("No active tenant");
            const { error } = await supabase.rpc("save_order_serials", {
                p_tenant_id: tenantId,
                p_order_id: orderId,
                p_product_id: line.productId,
                p_variant_id: line.variantId,
                p_serials: [...line.serials],
            });
            if (error) throw error;
            await queryClient.invalidateQueries({ queryKey: [...ORDER_SERIALS_KEY, tenantId, orderId] });
        },
        [tenantId, queryClient],
    );
    const findElsewhere = useCallback<SerialActions["findElsewhere"]>(
        async (serial, orderId) => {
            if (!tenantId) return null;
            const { data, error } = await supabase
                .from("order_serials")
                .select("orders!inner(order_id, customer_name)")
                .eq("tenant_id", tenantId)
                .eq("serial_key", serialKey(serial))
                .neq("order_id", orderId)
                .in("orders.status", STILL_OUT)
                .not("orders.is_return", "is", true)
                .is("orders.deleted_at", null)
                .order("added_at", { ascending: false })
                .limit(1);
            if (error) throw error;
            const [hit] = elsewhereSchema.parse(data);
            return hit ? { orderId: hit.orders.order_id, customerName: hit.orders.customer_name ?? "" } : null;
        },
        [tenantId],
    );
    const stickerProduct = useCallback<SerialActions["stickerProduct"]>(
        async (code) => {
            if (!tenantId) return null;
            const { data, error } = await supabase.rpc("sticker_product", { p_tenant_id: tenantId, p_code: code });
            if (error) throw error;
            return z.string().nullable().parse(data);
        },
        [tenantId],
    );
    return useMemo(() => ({ save, findElsewhere, stickerProduct }), [save, findElsewhere, stickerProduct]);
}
