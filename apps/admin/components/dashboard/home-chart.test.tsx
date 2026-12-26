// @vitest-environment jsdom
// The chart library was a fifth of Home's first download, for four charts that
// sit below the first screen. It now comes after the page: the card, its title
// and its numbers must not wait for it, and one lost connection is one message.
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/report-error", () => ({ reportError: vi.fn() }));

import { HomeChart } from "./home-chart";
import { RevenueBreakdown } from "./revenue-breakdown";
import { TimeToFirstOrder } from "./time-to-first-order";

const Drawn = ({ word }: { word: string }) => <p>{word}</p>;

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("HomeChart", () => {
  it("holds the chart's place until the chart is here", async () => {
    let arrive: (part: typeof Drawn) => void = () => {};
    const load = () => new Promise<typeof Drawn>((done) => { arrive = done; });
    render(<HomeChart load={load} props={{ word: "bars" }} coming={<p>coming</p>} />);
    expect(screen.getByText("coming")).toBeTruthy();
    await act(async () => arrive(Drawn));
    expect(screen.getByText("bars")).toBeTruthy();
    expect(screen.queryByText("coming")).toBeNull();
  });

  it("says a lost connection once, however many charts were waiting", async () => {
    const lost = () => Promise.reject(new Error("Failed to fetch"));
    render(
      <>
        <HomeChart load={() => lost()} props={{ word: "one" }} />
        <HomeChart load={() => lost()} props={{ word: "two" }} />
      </>,
    );
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(2));
    const ids = toast.error.mock.calls.map(([, options]) => (options as { id: string }).id);
    // The same id: the second message takes the place of the first.
    expect(new Set(ids).size).toBe(1);
  });
});

describe("the cards of Home", () => {
  it("show their title and numbers before the chart library is here", () => {
    render(
      <RevenueBreakdown
        breakdown={{ byPlan: [{ label: "Team", value: 75_000, color: "#111111" }], byCity: [] } as never}
      />,
    );
    expect(screen.getByText("Our fees by plan, last 90 days")).toBeTruthy();
    expect(screen.getByText("75,000 IQD")).toBeTruthy();
    expect(screen.getByText("75,000")).toBeTruthy();
  });

  it("draw the chart once it is here", async () => {
    const { container } = render(<TimeToFirstOrder buckets={[{ label: "Same Day", count: 4, isHighlight: true }] as never} />);
    expect(container.querySelector(".recharts-responsive-container")).toBeNull();
    await waitFor(() => expect(container.querySelector(".recharts-responsive-container")).toBeTruthy(), { timeout: 15_000 });
  }, 20_000);
});
