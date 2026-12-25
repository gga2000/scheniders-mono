import { normalizeIraqiMobile } from "@scheniders/shared";
import { basketSchema, checkBasket, type Basket, type BasketProduct, type BasketVariant } from "@scheniders/shared/basket-link";
import { toOmsGovernorateCode } from "@scheniders/shared/governorates";
import { routeCreateOrderDate } from "@/lib/order-date-guard";
import type { CreateOrderDraft } from "@/lib/orders/create-order-draft";
import { primeDistrictOfOrder } from "@/lib/prime/district";

/** A product as a basket is made from it. */
export interface BasketSourceProduct extends BasketProduct {
    tag_color: string | null;
    /** Neither has stock to run out of. */
    is_filler: boolean | null;
    is_supply: boolean | null;
}

/**
 * The New order form as the basket its customer gets (packages/shared
 * basket-link), read beside the shop's own products as they are now. Every
 * line notes two things the page needs when it opens: whether its price is the
 * shop's own, so it follows it, and whether there was enough of it, so running
 * out since is told.
 *
 * Null when this form is no basket: not a delivery order, a line that is not a
 * product this shop sells now (another shop's product is not among the ones
 * read), or a phone that is not an Iraqi mobile. The form says so before it
 * asks; this holds when it did not.
 */
export function basketFromDraft(
    draft: CreateOrderDraft,
    /** The sorry credit the window took off. */
    credit: number,
    products: readonly BasketSourceProduct[],
    variants: readonly BasketVariant[],
    now: number,
): Basket | null {
    const { form } = draft;
    const phone = normalizeIraqiMobile(form.phone);
    if (draft.orderType !== "delivery" || (form.phone.trim() && !phone)) return null;

    const productById = new Map(products.map((p) => [p.id, p]));
    const variantById = new Map(variants.map((v) => [v.id, v]));
    const parsed = basketSchema.safeParse({
        v: 1,
        lines: form.items
            .filter((item) => item.name.trim())
            .map((item) => {
                const product = productById.get(item.product_id ?? "");
                const variant = variantById.get(item.variant_id ?? "");
                return {
                    product_id: item.product_id,
                    variant_id: item.variant_id ?? null,
                    name: item.name,
                    variant_name: item.variant_name ?? null,
                    price: item.price,
                    quantity: item.quantity,
                    follows_price: item.price === Number(variant?.price ?? product?.price),
                    tracks_stock: !product?.is_filler && !product?.is_supply,
                    open_box: item.is_open_box ?? false,
                    note: item.note ?? null,
                    unit: item.unit ?? null,
                    unit_step: item.unit_step ?? null,
                    image_url: variant?.image_url || product?.image_url || null,
                    tag_color: item.tag_color ?? product?.tag_color ?? null,
                };
            }),
        discount: draft.discount,
        // It waits on a number, so without one there is none.
        credit: phone ? credit : 0,
        delivery_fee: draft.includeDeliveryFee ? draft.deliveryFee : 0,
        order: {
            customer_name: form.customer_name,
            phone,
            secondary_phone: normalizeIraqiMobile(form.secondary_phone),
            governorate_code: toOmsGovernorateCode(form.governorate_code || form.city || "") ?? null,
            address_details: form.address_details ?? null,
            notes: form.notes ?? null,
            internal_notes: form.internal_notes ?? null,
            source: form.source ?? "whatsapp",
            payment_status: form.payment_status ?? "cod",
            delivery_slot: form.delivery_slot ?? null,
            is_gift: form.is_gift ?? false,
            prime_district: primeDistrictOfOrder(form),
            scheduled_date: routeCreateOrderDate(draft.pickedCreatedAt, now).scheduledDate,
            is_test: form.is_test ?? false,
        },
    });
    if (!parsed.success) return null;

    // A line the team sends although there is not enough of it stays as it is.
    const atSend = checkBasket(parsed.data, products, variants).lines;
    const basket: Basket = {
        ...parsed.data,
        lines: parsed.data.lines.map((line, i) => ({ ...line, tracks_stock: line.tracks_stock && atSend[i].state === "ready" })),
    };
    // Whatever is gone now is not a product this shop sells.
    return checkBasket(basket, products, variants).lines.some((line) => line.state === "gone") ? null : basket;
}
