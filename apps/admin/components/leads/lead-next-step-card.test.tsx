// @vitest-environment jsdom
// The lead page's next step (Ali's board, idea 4): "Done, set the next" marks
// the open follow-up done and asks for the one after it; a refusal changes nothing.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { LeadFollowUp } from "@/types/leads";

const send = vi.hoisted(() => ({ step: vi.fn(), saveOnce: vi.fn(), toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/send-json", () => ({ sendStep: send.step }));
vi.mock("@/hooks/use-ask-ids", () => ({ useSaveOnce: () => send.saveOnce }));
vi.mock("sonner", () => ({ toast: send.toast }));

import { LeadNextStepCard } from "./lead-next-step-card";

const followUp = (over: Partial<LeadFollowUp> = {}) =>
  ({ id: "f1", title: "Send the price", scheduled_at: "2099-01-05T08:00:00Z", description: null, is_completed: false, ...over }) as LeadFollowUp;

function show(followUps: LeadFollowUp[]) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LeadNextStepCard leadId="l1" followUps={followUps} onSeeAll={vi.fn()} />
    </QueryClientProvider>,
  );
}
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });

beforeEach(() => {
  send.step.mockReset();
  send.saveOnce.mockReset();
  send.toast.error.mockReset();
});
afterEach(cleanup);

describe("the next step card", () => {
  it("marks the step done, then opens the form for the next one with a day ready", async () => {
    send.step.mockResolvedValue({});
    show([followUp()]);
    fireEvent.click(button("Done, set the next"));
    expect(await screen.findByText("Done. What is next?")).toBeTruthy();
    expect(send.step.mock.calls[0].slice(0, 3)).toEqual(["/api/leads/l1/follow-ups/f1", { is_completed: true }, "PATCH"]);
    expect(screen.queryByText(/Send the price/)).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>("When, in Baghdad time").value).toMatch(/T10:00$/);
    expect(button("Save the next step").disabled).toBe(false);
  });

  it("opens nothing and keeps the step when marking it done fails", async () => {
    send.step.mockRejectedValue(new Error("Could not mark the follow-up done."));
    show([followUp()]);
    fireEvent.click(button("Done, set the next"));
    await waitFor(() => expect(send.toast.error).toHaveBeenCalledWith("Could not mark the follow-up done."));
    expect(screen.getByText("Send the price")).toBeTruthy();
    expect(screen.queryByRole("form")).toBeNull();
    expect(button("Done, set the next").disabled).toBe(false);
  });

  it("says a step whose time has passed is overdue", () => {
    show([followUp({ scheduled_at: "2020-01-05T08:00:00Z" })]);
    expect(screen.getByText(/^Overdue:/).textContent).toContain("Sun 5 Jan 2020, 11:00");
  });

  it("asks for a step when none is planned, and saves it once for a double press", async () => {
    send.saveOnce.mockResolvedValue({});
    show([]);
    fireEvent.click(button("Set the next step"));
    fireEvent.change(screen.getByLabelText("Next step"), { target: { value: "Send samples" } });
    fireEvent.change(screen.getByLabelText("When, in Baghdad time"), { target: { value: "2099-01-05T11:00" } });
    fireEvent.click(button("Save the next step"));
    fireEvent.submit(screen.getByRole("form"));
    expect(await screen.findByText("No next step")).toBeTruthy();
    expect(send.saveOnce).toHaveBeenCalledTimes(1);
    expect(send.saveOnce.mock.calls[0].slice(0, 2)).toEqual([
      "/api/leads/l1/follow-ups",
      { title: "Send samples", description: undefined, scheduled_at: "2099-01-05T08:00:00.000Z" },
    ]);
  });

  it("keeps what was typed when the save fails, and says why", async () => {
    send.saveOnce.mockRejectedValue(new Error("Could not save the follow-up."));
    show([]);
    fireEvent.click(button("Set the next step"));
    fireEvent.change(screen.getByLabelText("Next step"), { target: { value: "Send samples" } });
    fireEvent.click(button("Save the next step"));
    expect((await screen.findByRole("alert")).textContent).toBe("Could not save the follow-up.");
    expect(screen.getByLabelText<HTMLInputElement>("Next step").value).toBe("Send samples");
  });
});
