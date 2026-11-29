import type { OrderItem, Product } from "@/lib/supabase";
import type { ProductVariant } from "@/types/product";
import { VOICE_CATALOGUE_MAX_LINES, voiceCatalogueLabel } from "@/lib/voice/voice-order-limits";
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
 * colour. Sent with the recording; Gemini answers with line numbers. Each
 * label is cut as the server cuts it, so the request stays within the size
 * the route accepts.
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
                ? [{ product, variant: null, label: voiceCatalogueLabel(name) }]
                : variants.map((variant) => ({ product, variant, label: voiceCatalogueLabel(`${name} - ${variant.name}`) }));
        })
        .slice(0, VOICE_CATALOGUE_MAX_LINES);
}

/** One product, size or colour, as new units (voice never picks open box). */
const lineKey = (line: Pick<OrderItem, "product_id" | "variant_id" | "is_open_box">) =>
    `${line.product_id ?? ""}:${line.variant_id ?? ""}:${line.is_open_box ? "open" : "new"}`;

export interface VoiceItemsFill {
    items: OrderItem[];
    /** Lines added, plus lines already in the order whose quantity changed. */
    changed: number;
}

/**
 * The order's lines with the products heard: a product the form does not
 * have yet is added (1 piece when no number was said); one it already has is
 * set to the quantity said ("3 of X" when X is in the order at 1 makes it 3)
 * and keeps its own when no number was said, so saying the order again
 * neither adds a line twice nor drops what was said or typed (audit E-08).
 */
export function withVoiceLines(catalogue: VoiceCatalogueLine[], heard: VoiceOrderItem[], have: OrderItem[]): VoiceItemsFill {
    const items = [...have];
    let changed = 0;
    for (const { ref, quantity } of heard) {
        const line = catalogue[ref - 1];
        if (!line) continue;
        const picked = pickedLine(line.product, line.variant, quantity ?? 1, false);
        const at = items.findIndex((item) => lineKey(item) === lineKey(picked));
        if (at === -1) {
            items.push(picked);
            changed += 1;
        } else if (quantity !== null && items[at].quantity !== quantity) {
            items[at] = { ...items[at], quantity };
            changed += 1;
        }
    }
    return { items, changed };
}
