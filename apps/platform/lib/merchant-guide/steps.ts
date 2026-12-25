// =====================================================================
// Merchant guide — where each foundation step happens in the app
// =====================================================================
// A step lives on a real page and points at real elements, found by their
// `data-guide` (or existing `data-testid`) attribute. When a step has several
// targets the guide walks them in order (name, then photo, then price...).
//
// The shop step is the exception: its name and logo are typed right on the
// guide card (guide-shop-step.tsx), so it has no page. The store tab sends a
// brand-new shop to the store picker, where the guide is hidden; walking
// there to upload one picture lost the guide (Ali, 29 Nov).
// =====================================================================

import type { FoundationStep } from "./foundation";
import type { GuideLineId } from "./script";

/** Store editor screens the guide may open. */
export type GuideEditorScreen = "brand_kit" | "shipping";

export interface GuideTarget {
    selector: string;
    line: GuideLineId;
}

export interface GuideStepLabels {
    labelKey: string;
    checkKey: string;
}

export interface GuideStepPlace extends GuideStepLabels {
    /** The page the step happens on (pathname prefix). */
    path: string;
    /** Where "Take me there" goes from any other page. */
    href: string;
    /** On the store editor, the screen that must be open. `null` = the canvas. */
    editorScreen?: GuideEditorScreen | null;
    targets: readonly GuideTarget[];
}

export const STORE_EDITOR_PATH = "/store/edit";

/** The wall of looks: the guide's look card leaves it to the wall (merchant-guide.tsx). */
export const STORE_LOOKS_PATH = "/store/looks";

/** The basics steps that happen on a page; the shop step happens on the card. */
export type PagedFoundationStep = Exclude<FoundationStep, "shop">;

export const FOUNDATION_LABELS: Record<FoundationStep, GuideStepLabels> = {
    shop: { labelKey: "guide.step.shop", checkKey: "guide.check.shop" },
    product: { labelKey: "guide.step.product", checkKey: "guide.check.product" },
    open: { labelKey: "guide.step.open", checkKey: "guide.check.open" },
};

export const FOUNDATION_PLACES: Record<PagedFoundationStep, GuideStepPlace> = {
    product: {
        path: "/products/new",
        href: "/products/new",
        ...FOUNDATION_LABELS.product,
        targets: [
            { selector: '[data-guide="product-name"]', line: "product.name" },
            { selector: '[data-guide="product-media"]', line: "product.photo" },
            { selector: '[data-guide="product-price"]', line: "product.price" },
            { selector: '[data-guide="product-stock"]', line: "product.stock" },
            { selector: '[data-guide="product-save"]', line: "product.save" },
        ],
    },
    open: {
        path: STORE_EDITOR_PATH,
        href: STORE_EDITOR_PATH,
        editorScreen: null,
        ...FOUNDATION_LABELS.open,
        targets: [{ selector: '[data-testid="publish-button"]', line: "open.publish" }],
    },
};

/**
 * The store editor listens for this to open a screen (or close one, back to
 * the canvas) without a reload, so the guide can bring the publish button
 * into view while the editor keeps its unsaved state.
 */
export const OPEN_EDITOR_SCREEN_EVENT = "merchant-guide:open-editor-screen";

export function isGuideEditorScreen(value: unknown): value is GuideEditorScreen | null {
    return value === null || value === "brand_kit" || value === "shipping";
}

/** Pages where the guide never shows: sign-in, the setup wizard, the till. */
export function guideHiddenOn(pathname: string): boolean {
    return (
        pathname.startsWith("/login") ||
        pathname.startsWith("/signup") ||
        pathname.startsWith("/join/") ||
        pathname.startsWith("/forgot-password") ||
        pathname.startsWith("/reset-password") ||
        pathname.startsWith("/landing") ||
        pathname.startsWith("/legal/") ||
        pathname === "/android" ||
        pathname.startsWith("/oauth") ||
        pathname.startsWith("/store/onboarding") ||
        pathname.startsWith("/till")
    );
}
