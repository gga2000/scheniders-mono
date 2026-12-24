import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const state = vi.hoisted(() => ({ endsAt: null as string | null }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, vars?: Record<string, unknown>) => (vars ? `${k}:${JSON.stringify(vars)}` : k) }),
}));
// Its fetch-ahead needs the app's router and query client (quiet-link.test.tsx covers that); here only the link matters.
vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: (props: React.ComponentProps<"a">) => <a {...props} /> }));
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => false }));
vi.mock("@/hooks/use-tenant", () => ({
    useTenant: () => ({ data: { status: "trial", plan: "starter", trial_ends_at: state.endsAt } }),
}));

const { TrialChip } = await import("./trial-chip");
const { trialCalendarDaysLeft } = await import("@/components/settings/billing/billing-format");

// 10:00 in Baghdad on 15 December.
beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-15T07:00:00Z") }));
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});
const shownDays = () => screen.queryByTestId("trial-chip")?.querySelector("span")?.textContent ?? null;

describe("TrialChip", () => {
    it.each([
        ["ends at 18:00 today", "2026-12-15T15:00:00Z", 0],
        ["ends at 08:00 tomorrow", "2026-12-16T05:00:00Z", 1],
        ["ends at 18:00 tomorrow, as the banner says it", "2026-12-16T15:00:00Z", 1],
        ["ends at 01:00 in Baghdad the day after", "2026-12-16T22:00:00Z", 2],
    ])("counts Baghdad days: a trial that %s", (_, endsAt, days) => {
        state.endsAt = endsAt;
        render(<TrialChip />);
        expect(shownDays()).toBe(String(days));
        expect(trialCalendarDaysLeft(endsAt)).toBe(days);
    });

    it("is gone once the trial has ended", () => {
        state.endsAt = "2026-12-15T06:59:00Z";
        render(<TrialChip />);
        expect(screen.queryByTestId("trial-chip")).toBeNull();
    });
});
