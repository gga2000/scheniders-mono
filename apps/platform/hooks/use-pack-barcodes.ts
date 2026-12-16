"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { barcodeKey, type BarcodeBook } from "@/lib/packing/pack-scan";

const PAGE = 1000;
const productRow = z.object({ id: z.string(), barcode: z.string() });
const variantRow = z.object({ id: z.string(), product_id: z.string(), barcode: z.string() });

/** Every row of a barcode read: the API returns at most 1,000 rows a request. */
async function allRows<T>(read: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>, schema: z.ZodType<T>): Promise<T[]> {
    const rows: T[] = [];
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await read(from, from + PAGE - 1);
        if (error) throw new Error(error.message);
        const page = z.array(schema).parse(data ?? []);
        rows.push(...page);
        if (page.length < PAGE) return rows;
    }
}

/**
 * The shop's product barcodes (products and their sizes), for the packing
 * station: a product with one is confirmed by scanning it, a product without
 * by tapping its photo. Read once when the station opens.
 */
export function usePackBarcodes(enabled: boolean) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["pack-barcodes", tenantId],
        enabled: enabled && tenantId !== null,
        staleTime: 5 * 60_000,
        queryFn: async (): Promise<BarcodeBook> => {
            const book = new Map<string, string>();
            if (!tenantId) return book;
            const [products, variants] = await Promise.all([
                allRows((from, to) => supabase.from("products").select("id, barcode").eq("tenant_id", tenantId).not("barcode", "is", null).neq("barcode", "").order("id").range(from, to), productRow),
                allRows((from, to) => supabase.from("product_variants").select("id, product_id, barcode").eq("tenant_id", tenantId).not("barcode", "is", null).neq("barcode", "").order("id").range(from, to), variantRow),
            ]);
            for (const row of products) book.set(barcodeKey(row.id), row.barcode);
            for (const row of variants) book.set(barcodeKey(row.product_id, row.id), row.barcode);
            return book;
        },
    });
}
