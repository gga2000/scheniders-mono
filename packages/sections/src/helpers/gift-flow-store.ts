"use client";

// =====================================================================
// gift-flow-store — which gift the shopper is sending
// =====================================================================
// The occasion rail and the gift flow are separate sections; this store is
// the wire between them. «أهديها» on a rail card opens the flow's sheet for
// that product when a gift flow is on the page (it says so by mounting),
// and otherwise the card simply links to the product page, where the flow
// lives. Not persisted: a half-written card belongs to one visit.
// =====================================================================

import { create } from "zustand";
import type { GiftOccasionId } from "@scheniders/shared";

interface GiftFlowState {
  /** How many gift flows are mounted on the page (0 = none). */
  mounted: number;
  mount: () => () => void;
  /** The product being sent, or null when the sheet is closed. */
  productId: string | null;
  /** The occasion the shopper had picked, so the card offers its messages. */
  occasion: GiftOccasionId | null;
  /** Words already written for the card elsewhere on the page; empty = none. */
  draft: string;
  open: (productId: string, occasion?: GiftOccasionId | null, draft?: string) => void;
  close: () => void;
}

export const useGiftFlow = create<GiftFlowState>()((set) => ({
  mounted: 0,
  mount: () => {
    set((s) => ({ mounted: s.mounted + 1 }));
    return () => set((s) => ({ mounted: Math.max(0, s.mounted - 1) }));
  },
  productId: null,
  occasion: null,
  draft: "",
  open: (productId, occasion = null, draft = "") => set({ productId, occasion, draft }),
  close: () => set({ productId: null }),
}));
