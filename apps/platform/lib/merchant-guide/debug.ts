/**
 * The guide's checking panel (components/merchant-guide/guide-debug-panel.tsx):
 * where a shop stands in the onboarding, worked out the same way the guide
 * itself decides what to show (components/merchant-guide/merchant-guide.tsx).
 * For Ali's step-by-step test of a new store (16 Dec); merchants never see it.
 */
import { GUIDE_EVENTS, type GuideEvent } from "./events";
import { FOUNDATION_STEPS, lookCardDue, nextFoundationStep, type FoundationStatus, type FoundationStep } from "./foundation";

/** The panel opens with ?guide-debug=1 on any page and stays open on this device. */
export const GUIDE_DEBUG_PARAM = "guide-debug";
export const GUIDE_DEBUG_STORAGE_KEY = "fermiGuideDebug";

/** Whether the panel was left open on this device. */
export function readGuideDebugOpen(): boolean {
    try {
        return window.localStorage.getItem(GUIDE_DEBUG_STORAGE_KEY) === "1";
    } catch {
        // Storage blocked (private mode, policy): the panel opens from the address only.
        return false;
    }
}

export interface GuideStageInput {
    signedIn: boolean;
    isAdmin: boolean;
    hiddenHere: boolean;
    /** null while the record loads, and for a shop that never opened the guide. */
    progress: {
        welcomed: boolean;
        logoLater: boolean;
        /** The look card after the logo is behind them (phases.look_picked_at). */
        lookPicked: boolean;
        foundationDoneAt: string | null;
        doneSeenAt: string | null;
    } | null;
    progressLoaded: boolean;
    status: FoundationStatus | null;
}

export type GuideStage =
    | { kind: "signed_out" | "staff" | "hidden" | "loading" | "intro" | "saving" | "look_card" | "done_card" | "after_basics" }
    | { kind: "step"; step: FoundationStep; index: number };

const STEP_LABEL: Record<FoundationStep, string> = {
    shop: "Shop name + logo",
    product: "First product (photo, price, stock)",
    open: "Open the shop (publish in the store editor)",
};

/** What the guide shows on this page now. */
export function guideStage(input: GuideStageInput): GuideStage {
    if (!input.signedIn) return { kind: "signed_out" };
    if (!input.isAdmin) return { kind: "staff" };
    if (input.hiddenHere) return { kind: "hidden" };
    if (!input.progressLoaded) return { kind: "loading" };
    const p = input.progress;
    if (p?.doneSeenAt) return { kind: "after_basics" };
    if (p?.foundationDoneAt) return { kind: "done_card" };
    if (!p?.welcomed) return { kind: "intro" };
    if (!input.status) return { kind: "loading" };
    const step = nextFoundationStep(input.status, p.logoLater);
    if (!step) return { kind: "saving" };
    if (lookCardDue(input.status, p.lookPicked)) return { kind: "look_card" };
    return { kind: "step", step, index: FOUNDATION_STEPS.indexOf(step) + 1 };
}

export function guideStageLabel(stage: GuideStage): string {
    switch (stage.kind) {
        case "signed_out":
            return "Not signed in to a shop";
        case "staff":
            return "Staff tour (this login is not the owner or a manager)";
        case "hidden":
            return "Guide is hidden on this page";
        case "loading":
            return "Loading…";
        case "intro":
            return "Film intro, then the welcome questions";
        case "saving":
            return "All three basics done, saving";
        case "look_card":
            return "The look card right after the logo: three looks for the trade";
        case "done_card":
            return "Basics finished card";
        case "after_basics":
            return "After the basics: «دليلك» list and the tours";
        case "step":
            return `Basics step ${stage.index} of 3: ${STEP_LABEL[stage.step]}`;
    }
}

export interface StepTime {
    event: GuideEvent;
    /** When it was first reached; null while it is still ahead. */
    at: string | null;
    /** Milliseconds since the step before it that was reached; null for the first or one still ahead. */
    tookMs: number | null;
}

/** Every guide step in order, when it was reached, and how long it took after the one before. */
export function stepTimes(recorded: readonly { event: string; created_at: string }[]): StepTime[] {
    const at = new Map(recorded.map((row) => [row.event, row.created_at]));
    let previous: string | null = null;
    return GUIDE_EVENTS.map((event) => {
        const when = at.get(event) ?? null;
        const tookMs = when && previous ? Math.max(0, Date.parse(when) - Date.parse(previous)) : null;
        if (when) previous = when;
        return { event, at: when, tookMs };
    });
}

/** 95 000 ms -> "1m 35s"; under a minute -> "35s"; an hour or more -> "1h 05m". */
export function formatTook(ms: number): string {
    const seconds = Math.round(ms / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
    return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}
