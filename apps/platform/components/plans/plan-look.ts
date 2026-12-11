import type { PlanFeature } from "@scheniders/shared/plan-features";

/**
 * The look of the paid plans (Ali, 2026-12-11, "ink and neon and A"): what IS
 * Team wears the sidebar's ink and its neon accent (the lock badge, the
 * locked-tool panel, the Team plan card, every upgrade button); the everyday
 * reminders stay soft pastel cards like Home's: yellow while time or room
 * runs out, pink at a limit. The accent follows the sidebar's (neon, or
 * Fermi red when the merchant picked it), so the two always match.
 */
export const PLAN_INK = "bg-(--ink) text-(--ink-contrast)";
/** A raised block on the ink surface. */
export const PLAN_INK_RAISED = "bg-white/[0.07]";
/** Quiet text on the ink surface. */
export const PLAN_INK_MUTED = "text-stone-400";
/** The upgrade button on the ink surface: an accent fill. */
export const PLAN_BUTTON_ON_INK =
    "bg-(--nav-accent) text-(--nav-accent-fg) transition-[filter] hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--nav-accent)";
/** The upgrade button on a light surface: ink with accent words. A link with it also takes data-plan-button (app/globals.css keeps its look in dark). */
export const PLAN_BUTTON = "bg-(--ink) text-(--nav-accent) transition-colors hover:bg-(--ink-hover) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ink)";
/** The quiet second button on a soft card (Home's .pastel-card-yellow / -pink). */
export const PLAN_BUTTON_SOFT = "bg-white/85 text-foreground transition-colors hover:bg-white dark:bg-white/10 dark:hover:bg-white/15";

/**
 * What each plan opens over the one below it, among the switches the app
 * already enforces: the tools merchants ask about first. The plans page
 * lists them; the upgrade panel shows a few under «وياها تنفتح».
 */
export const PLAN_HIGHLIGHTS: Partial<Record<string, readonly PlanFeature[]>> = {
    growth: ["whatsapp.auto", "shield.report", "carts.recovery", "ads.meta", "offers", "products.unlimited"],
    professional: ["claude.mcp"],
};
