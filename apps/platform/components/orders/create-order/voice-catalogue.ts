import type { OrderItem, Product } from "@/lib/supabase";
import type { ProductVariant } from "@/types/product";
import type { PickedOrderLine } from "@/types/order";
import { VOICE_CATALOGUE_MAX_LINES } from "@/lib/voice/voice-order-limits";
import type { VoiceOrderItem } from "@/lib/voice/order-from-voice";
import { pickedLine, sellableVariants } from "../product-picker";

/** One line «احجي الطلب» can pick: a product, or one size or colour of it. */
export interface VoiceCatalogueLine {
    product: Product;
    variant: ProductVariant | null;
    /** What Gemini reads, e.g. "تيشيرت قطن (تيشيرت) - M / أسود". */
    label: string;
}

/**
 * The products the merchant can name in a voice order, as the picker offers
 * them (active, not supplies; real stock before filler), one line per size or
 * colour. Sent with the recording; Gemini answers with line numbers.
 */
export function voiceCatalogue(products: Product[]): VoiceCatalogueLine[] {
    const sellable = products.filter((product) => !product.is_archived && !product.is_supply);
    const ordered = [...sellable.filter((product) => !product.is_filler), ...sellable.filter((product) => product.is_filler)];
    return ordered
        .flatMap((product): VoiceCatalogueLine[] => {
            const short = product.short_name?.trim();
            const name = short && short !== product.name ? `${product.name} (${short})` : product.name;
            const variants = sellableVariants(product);
            return variants.length === 0
                ? [{ product, variant: null, label: name }]
                : variants.map((variant) => ({ product, variant, label: `${name} - ${variant.name}` }));
        })
        .slice(0, VOICE_CATALOGUE_MAX_LINES);
}

const lineKey = (line: Pick<OrderItem, "product_id" | "variant_id">) => `${line.product_id ?? ""}:${line.variant_id ?? ""}`;

/**
 * The order lines for the products heard, leaving out any the form already
 * has, so saying the order again does not add them twice.
 */
export function voiceLines(catalogue: VoiceCatalogueLine[], heard: VoiceOrderItem[], have: OrderItem[]): PickedOrderLine[] {
    const taken = new Set(have.map(lineKey));
    return heard.flatMap(({ ref, quantity }) => {
        const line = catalogue[ref - 1];
        if (!line) return [];
        const picked = pickedLine(line.product, line.variant, quantity, false);
        return taken.has(lineKey(picked)) ? [] : [picked];
    });
}
