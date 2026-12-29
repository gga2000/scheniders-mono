"use client";

// =====================================================================
// checkout-receipt — what the order form knows and the receipt must show
// =====================================================================
// The order form and the order summary are two sections of one page. The
// friend's code, the points, the shop's credit and a total the server raised
// live in the form; without them the receipt adds up to another total than
// the order button.
//
// The lines of an order just placed are kept here too. The cart empties the
// moment the order is in, and the thank-you page can take seconds to open on
// a slow phone: until then the page still shows what was ordered.
//
// In memory only: a reload starts from the saved cart again.
// =====================================================================

import { create } from "zustand";
import type { CartItem } from "@scheniders/shared";

export interface CheckoutReceipt {
  /** What the friend's code takes off, after the offer, the code and the bundles. */
  referral: number;
  /** What the points take off, after those. */
  points: number;
  /** What the shop's sorry credit takes off, last. */
  credit: number;
  /** The server's figures, once the shopper has been told them. */
  agreed: { total: number; deliveryFee: number } | null;
  /** The lines of the order just placed. */
  placed: CartItem[] | null;
  /** Its number, for the order button. */
  number: string;
}

export const EMPTY_RECEIPT: CheckoutReceipt = { referral: 0, points: 0, credit: 0, agreed: null, placed: null, number: "" };

export const useCheckoutReceipt = create<CheckoutReceipt>()(() => EMPTY_RECEIPT);
