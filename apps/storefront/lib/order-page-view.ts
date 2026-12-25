import type { CustomerOrderStage } from "@scheniders/shared";
import type { OrderPageLevel } from "@scheniders/shared/order-page-token";
import type { ShopperRequestKind } from "@scheniders/shared/order-page";

// What the shopper's order page receives (GET /api/my-order). Types only, so
// the browser half never pulls the server half in.

export interface OrderPageLine {
  /** Place in the order's own list: names the line in a change. */
  index: number;
  product_id: string;
  variant_id: string | null;
  name: string;
  variant_name: string | null;
  image_url: string | null;
  price: number;
  quantity: number;
  /** A plain line sold by size or colour: the shopper may swap it. */
  can_swap: boolean;
}

export interface OrderPageRequest {
  kind: ShopperRequestKind;
  status: "open" | "done" | "declined";
  reply: string | null;
  created_at: string;
}

export interface OrderPageMoney {
  delivery_fee: number;
  discount: number;
  /** Lines less the discount, plus this, plus delivery, is the total. Below 0
   *  for an old piece given back, or a price the shop lowered by hand. */
  adjustment: number;
  total: number;
  /** What the courier collects at the door: 0 on a paid order. */
  collect: number;
  /** What the courier hands back, when a replacement costs less. */
  pay: number;
}

export interface OrderPageOrder {
  id: string;
  number: string;
  level: OrderPageLevel;
  stage: CustomerOrderStage;
  placed_at: string;
  customer_name: string | null;
  /** Whole at "full", masked at "view". */
  phone: string;
  /** Null at "view". */
  address: { governorate: string; city: string; details: string } | null;
  lines: OrderPageLine[];
  is_gift: boolean;
  is_replacement: boolean;
  /** The money is already with the shop. */
  paid: boolean;
  /** Null (and every line's price 0) on a gift opened at "view". */
  money: OrderPageMoney | null;
  self_confirmed_at: string | null;
  can: {
    confirm: boolean;
    edit: boolean;
    /** Swap or add a piece. */
    pieces: boolean;
    phone: boolean;
    /** "now": cancels it. "ask": the shop already confirmed, so it is asked. */
    cancel: "now" | "ask" | null;
    not_home: boolean;
    exchange: boolean;
    problem: boolean;
  };
  requests: OrderPageRequest[];
}

export interface OrderPageData {
  orders: OrderPageOrder[];
  door: { open_before_paying: boolean; exchange_days: number | null };
  /** What the shop usually takes for an exchange trip, or null when it set none. */
  exchange_fee: number | null;
}

/** One product as the "add a piece" and "exchange" pickers show it. */
export interface PickerProduct {
  id: string;
  name: string;
  image_url: string | null;
  price: number;
  variants: { id: string; name: string; price: number }[];
}

/** Why a change did not go through; the page has a line for each. */
export type OrderPageError = "invalid" | "phone" | "closed" | "changed" | "sold_out" | "limit" | "rate" | "gone" | "server";
