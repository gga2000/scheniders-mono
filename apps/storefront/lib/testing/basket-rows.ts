// Rows of a shop with one basket its team sent, for the tests of the link,
// its picture and the order made from it. Test-only.
import type { Row } from "./fake-supabase";

export const TENANT = "11111111-1111-4111-8111-111111111111";
export const STORAGE = "https://project.supabase.co/storage/v1/object/public/product-images";
export const [A, B] = ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"] as const;
export const CODE = "sczc9qm4vw";
export const BASKET_ID = "80f1a214-d5ba-40a6-b0ed-e4926247e1df";

export const line = (product_id: string, over: object = {}) => ({
  product_id, variant_id: null, name: "انفوي", variant_name: null, price: 29_750, quantity: 1, follows_price: true, tracks_stock: true,
  open_box: false, note: null, unit: null, unit_step: null, image_url: null, tag_color: null, ...over,
});

export const basket = (lines: object[], order: object = {}) => ({
  v: 1, lines, discount: 0, credit: 0, delivery_fee: 5000,
  order: {
    customer_name: null, phone: null, secondary_phone: null, governorate_code: null, address_details: null, notes: null, internal_notes: null,
    source: "whatsapp", payment_status: "cod", delivery_slot: null, is_gift: false, prime_district: null, scheduled_date: null, is_test: false, ...order,
  },
});

export const product = (id: string, over: Row = {}): Row => ({
  id, tenant_id: TENANT, name: "Envoy", display_name: "انفوي بلو", price: "31000", image_url: `${STORAGE}/${id}.jpg`, is_archived: false,
  stock_quantity: 5, reserved_quantity: 0, open_box_quantity: 0, ...over,
});

export const linkRow = (over: Row = {}): Row => ({
  id: BASKET_ID, tenant_id: TENANT, code: CODE, basket: basket([line(A)]), created_by: "noor",
  expires_at: new Date(Date.now() + 60_000).toISOString(), order_id: null, ordered_at: null, ...over,
});
