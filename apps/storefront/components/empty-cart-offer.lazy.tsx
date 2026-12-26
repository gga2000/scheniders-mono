"use client";

// Loaded only on a cart or checkout that has something to offer under its
// empty message: see reorder/reorder-opener.lazy.tsx for why.
import dynamic from "next/dynamic";

export const EmptyCartOffer = dynamic(() => import("./empty-cart-offer.client").then((m) => m.EmptyCartOffer));
