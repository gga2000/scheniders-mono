"use client";

// The quantity-price cards for the plain add-to-cart section, downloaded only
// for a product that has quantity prices. The express order form always has
// room for them and imports the .client module itself, as tests do (vitest
// alias).
import dynamic from "next/dynamic";

export const OfferCards = dynamic(() => import("./offer-cards.client").then((m) => m.OfferCards));
