"use client";

import { create } from "zustand";
import type { FoundationStep } from "@/lib/merchant-guide/foundation";
import type { ProductWalkDraft } from "@/lib/merchant-guide/product-walk";
import type { ShippingMode } from "@/lib/shipping-mode";

export type GuideProductDraft = ProductWalkDraft;

/**
 * The store editor's Publish, handed to the guide while the basics' last
 * step runs: the guide's own card shows what goes live and opens the shop,
 * in place of the editor's sheet of tips (Ali, 29 Nov).
 */
export interface GuideOpenRequest {
    /** The name and logo the editor is about to publish. */
    name: string;
    logoUrl: string;
    /** Publishes the editor's store; false when it didn't go through. */
    publish: () => Promise<boolean>;
}

interface GuideSetupState {
    /**
     * The basics step the guide is on, or null when the guide isn't running
     * the basics. Pages read it to simplify themselves while a new shop sets up.
     */
    step: FoundationStep | null;
    /** What the merchant has typed on the new-product page, while the guide walks it. */
    productDraft: GuideProductDraft | null;
    /**
     * Height of a bar fixed to the bottom of the screen (the phone store
     * editor's toolbar), so the guide's pill and card float above it. 0 when
     * there is none.
     */
    bottomInset: number;
    /** «نشر» pressed in the store editor during the basics' last step; null otherwise. */
    openRequest: GuideOpenRequest | null;
    /**
     * The guide's dispatch practice is on the desk: it ticks only the practice
     * orders, so a real confirmed order never ships with them by one click
     * (new-merchant test, 29 Nov). A real order can still be ticked by hand.
     */
    practiceDesk: boolean;
    /** The answer on the store editor's delivery screen while it is open; null otherwise (the prices walk). */
    editorShipping: ShippingMode | null;
    /** The open store editor holds changes customers don't see yet; null off the editor (the prices walk). */
    editorUnpublished: boolean | null;
    /** The place in the app's side bar kept for the guide's button; null where there is no side bar (phones, the store editor). */
    sideSlot: HTMLElement | null;
    /** The side bar is folded to icons. */
    sideFolded: boolean;
    /** Brings the basics back while the merchant looks around and the guide is folded away; null otherwise. */
    resume: (() => void) | null;
    setSideSlot: (slot: HTMLElement | null) => void;
    setSideFolded: (folded: boolean) => void;
    setStep: (step: FoundationStep | null) => void;
    setProductDraft: (draft: GuideProductDraft | null) => void;
    setBottomInset: (px: number) => void;
    setOpenRequest: (request: GuideOpenRequest | null) => void;
    setPracticeDesk: (on: boolean) => void;
    setEditorShipping: (mode: ShippingMode | null) => void;
    setEditorUnpublished: (unpublished: boolean | null) => void;
    setResume: (resume: (() => void) | null) => void;
}

export const useGuideSetup = create<GuideSetupState>((set) => ({
    step: null,
    productDraft: null,
    bottomInset: 0,
    openRequest: null,
    practiceDesk: false,
    editorShipping: null,
    editorUnpublished: null,
    sideSlot: null,
    sideFolded: false,
    resume: null,
    setSideSlot: (sideSlot) => set({ sideSlot }),
    setSideFolded: (sideFolded) => set({ sideFolded }),
    setStep: (step) => set({ step }),
    setProductDraft: (productDraft) => set({ productDraft }),
    setBottomInset: (bottomInset) => set({ bottomInset }),
    setOpenRequest: (openRequest) => set({ openRequest }),
    setPracticeDesk: (practiceDesk) => set({ practiceDesk }),
    setEditorShipping: (editorShipping) => set({ editorShipping }),
    setEditorUnpublished: (editorUnpublished) => set({ editorUnpublished }),
    setResume: (resume) => set({ resume }),
}));

/** The guide's pill, notes and list rest this far above the bottom edge. */
const GUIDE_PILL_BOTTOM = 24;

/** Where the guide's bottom row sits now: clear of any bar fixed to the bottom. */
export function useGuidePillBottom(): number {
    return useGuideSetup((s) => GUIDE_PILL_BOTTOM + s.bottomInset);
}

/** True while a new shop is still doing the basics with the guide. */
export function useGuideSetupActive(): boolean {
    return useGuideSetup((s) => s.step !== null);
}
