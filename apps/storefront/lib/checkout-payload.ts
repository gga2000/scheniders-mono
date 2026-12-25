import { z } from "zod";
import { IRAQ_GOVERNORATES, type GovernorateCode } from "@scheniders/shared";

// Lives outside app/actions/checkout.ts because a "use server" module may only
// export async functions.

const GOVERNORATE_CODES = IRAQ_GOVERNORATES.map((g) => g.code) as [
  GovernorateCode,
  ...GovernorateCode[],
];

/**
 * The `submitCheckout` server action is a public endpoint: Next.js exposes
 * every exported server action to any HTTP client, so its argument is
 * untrusted input regardless of which form calls it. Everything is
 * validated and length-bounded here; prices and totals are still recomputed
 * server-side from the database.
 */
export const submitCheckoutPayloadSchema = z.object({
  tenantId: z.string().uuid(),
  /** EC17: dedupe key for a re-submitted order (flaky-3G retry). */
  idempotencyKey: z.string().min(8).max(100).optional(),
  /** Discount engine: coupon code (validated + priced server-side). */
  couponCode: z.string().trim().min(1).max(64).optional(),
  /** Pixel Purchase event_id — reused by the CAPI server twin for dedup. */
  purchaseEventId: z.string().min(8).max(100).optional(),
  /** Loyalty redemption request. Honoured only with `loyaltyOrderNumber` (see checkout.ts). */
  redeemPoints: z.number().int().min(0).optional(),
  /** Loyalty: a previous order number of this phone in this store — the
   *  proof a redemption needs, re-checked server-side (lib/loyalty-proof). */
  loyaltyOrderNumber: z.string().trim().min(1).max(40).optional(),
  /** Referral: a friend's code; eligibility + amount are re-resolved server-side. */
  referralCode: z.string().min(1).max(32).optional(),
  /** The order form's add-on box was on screen (its bump id). Counting only:
   *  recorded as shown when it is a live bump of a product in this order. */
  offerShown: z.string().uuid().optional(),
  /** Offers the page counted into the total it showed. The checkout refuses
   *  the order when one no longer holds, rather than charge more. */
  offersShown: z.array(z.string().uuid()).max(20).optional(),
  /** The total the button showed (goods after discounts, plus delivery). An
   *  order that comes to more is not placed. Absent from pages loaded before
   *  the forms sent it. */
  shownTotal: z.number().finite().min(0).optional(),
  /** The delivery day and window the shopper chose (Menu template). Checked
   *  again against the store's schedule at submit (`findDeliveryOption`). */
  delivery: z
    .object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      window_id: z.string().min(1).max(40),
    })
    .optional(),
  /** A gift: the customer below is the SENDER (every confirmation goes to
   *  them), the address is the receiver's, and the receiver is the courier's
   *  contact. The message is normalised and capped at 140 server-side. */
  gift: z
    .object({
      message: z.string().max(1000),
      anonymous: z.boolean(),
      surprise: z.boolean(),
      recipient_name: z.string().trim().min(2).max(200),
      recipient_phone: z.string().trim().min(1).max(32),
      payer: z.enum(["sender", "recipient"]),
    })
    .optional(),
  customer: z.object({
    customer_name: z.string().trim().min(1).max(200),
    phone: z.string().trim().min(1).max(32),
    alt_phone: z.string().trim().max(32).nullish(),
    governorate_code: z.enum(GOVERNORATE_CODES),
    city: z.string().trim().min(1).max(200),
    address_details: z.string().trim().min(1).max(1000),
    notes: z.string().max(2000).optional(),
  }),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        // Looked up tenant-scoped; an id that matches nothing is "unavailable".
        variant_id: z.string().min(1).max(64).nullable(),
        name: z.string().max(500),
        variant_name: z.string().max(500).nullable(),
        price: z.number().finite(),
        quantity: z.number().int(),
        /** Build-your-own box: the piece product ids in slot order. Checked
         *  against the box product and each piece (shared `checkBoxLine`). */
        box_pieces: z.array(z.string().uuid()).max(60).optional(),
        /** Gift wrap on every unit of the line; priced by the server from
         *  the store's own wrap price (`giftWrapPrice`). */
        gift_wrap: z.boolean().optional(),
      }),
    )
    // Empty carts are answered by the action with a specific message.
    .max(100),
});

export type SubmitCheckoutPayload = z.infer<typeof submitCheckoutPayloadSchema>;
