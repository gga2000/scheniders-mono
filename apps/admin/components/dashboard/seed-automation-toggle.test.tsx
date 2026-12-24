// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

/*
 * Home's Seed Automation switch showed "off" when its state could not be
 * read. It now offers no switch it cannot back: the button is disabled and
 * says the state could not be read.
 */

// The console's API calls go through adminFetch, which adds the session's
// token; here it passes each call to the fetch the test answers.
vi.mock("@/lib/admin-fetch", () => ({ adminFetch: (input: string, init?: RequestInit) => fetch(input, init) }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/hooks/use-admin-auth", () => ({ useCan: () => () => true }));

const { SeedAutomationToggle } = await import("./seed-automation-toggle");

const answer = (status: number, body: unknown) => () => Promise.resolve(new Response(JSON.stringify(body), { status }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SeedAutomationToggle", () => {
  it("is disabled and says so when the state could not be read", async () => {
    vi.stubGlobal("fetch", vi.fn(answer(500, { error: "Could not read whether Seed Automation is on." })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<SeedAutomationToggle />);

    const button = await screen.findByRole("switch", { name: "Demo orders: Could not read whether demo orders are on." });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it("asks once more before it switches", async () => {
    const calls = vi.fn(answer(200, { active: false, jobs: [] }));
    vi.stubGlobal("fetch", calls);
    render(<SeedAutomationToggle />);

    const button = await screen.findByRole("switch", { name: "Demo orders: off" });
    expect((button as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(button);
    expect(screen.getByText("Start new demo orders?")).toBeTruthy();
    expect(calls).toHaveBeenCalledTimes(1); // the first read only
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await waitFor(() => expect(calls).toHaveBeenCalledTimes(2));
  });
});
