// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConsoleLangProvider } from "@/lib/console-lang";

/* Giving a task, with the shop it is about (the row in My work then opens that shop) and its time, on the 24-hour clock. */

const sendStep = vi.hoisted(() => vi.fn());
vi.mock("@/lib/send-json", () => ({ sendStep }));
const LAMSA = { id: "00000000-0000-4000-8000-000000000101", name: "Lamsa Perfumes", number: 100231 };
vi.mock("@/hooks/use-my-work", () => ({
  MY_WORK_KEY: ["my-work"],
  useFind: (query: string) => ({ data: { query, shops: query.toLowerCase().startsWith("lam") ? [LAMSA] : [] }, isError: false, isFetching: false }),
}));

const { GiveTaskDialog } = await import("./give-task-dialog");

const KARRAR = { id: "00000000-0000-4000-8000-000000000002", name: "Karrar" };

beforeEach(() => {
  sendStep.mockReset().mockResolvedValue({});
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ConsoleLangProvider lang="en">
        <GiveTaskDialog personId={KARRAR.id} people={[KARRAR]} onClose={() => undefined} />
      </ConsoleLangProvider>
    </QueryClientProvider>,
  );
});
afterEach(cleanup);

const write = (title: string) => fireEvent.change(screen.getByLabelText("The task"), { target: { value: title } });
const give = () => fireEvent.click(screen.getByRole("button", { name: "Give it to Karrar" }));
const sent = () => sendStep.mock.calls[0].slice(0, 3);

describe("the shop on a task", () => {
  it("goes with the task once it is picked by name", async () => {
    write("Call them about renewing");
    fireEvent.change(screen.getByRole("combobox", { name: "Shop name or number" }), { target: { value: "Lam" } });
    fireEvent.click(await screen.findByRole("button", { name: /Lamsa Perfumes/ }));
    give();
    await waitFor(() => expect(sendStep).toHaveBeenCalled());
    expect(sent()).toEqual(["/api/staff-tasks", { to: KARRAR.id, title: "Call them about renewing", note: null, tenant_id: LAMSA.id, due_at: null }, "POST"]);
  });

  it("is optional, and Enter in its box picks the shop without sending the task", async () => {
    write("Tidy the inbox");
    const box = screen.getByRole("combobox", { name: "Shop name or number" });
    fireEvent.change(box, { target: { value: "Lam" } });
    await screen.findByRole("button", { name: /Lamsa Perfumes/ });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(sendStep).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "No shop" }));
    give();
    await waitFor(() => expect(sendStep).toHaveBeenCalled());
    expect(sent()[1]).toMatchObject({ tenant_id: null });
  });

  it("is not asked for a task that repeats", async () => {
    write("Check yesterday's receipts");
    fireEvent.click(screen.getByRole("button", { name: "Every day" }));
    expect(screen.queryByRole("combobox", { name: "Shop name or number" })).toBeNull();
    expect(screen.getByText("Every day at 10:00, until you stop it. If it is about one shop, write its name in the task.")).toBeTruthy();
    give();
    await waitFor(() => expect(sendStep).toHaveBeenCalled());
    expect(sent()[0]).toBe("/api/staff-repeats");
    expect(sent()[1]).not.toHaveProperty("tenant_id");
  });
});

describe("its time", () => {
  const pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it("is picked from a list on the 24-hour clock, for a task that repeats", async () => {
    write("Check yesterday's receipts");
    fireEvent.click(screen.getByRole("button", { name: "Every week" }));
    const times = [...(screen.getByLabelText("Time, Baghdad") as HTMLSelectElement).options].map((option) => option.value);
    expect(times).toHaveLength(48);
    expect([times[0], times[1], times.at(-1)]).toEqual(["00:00", "00:30", "23:30"]);
    pick("Time, Baghdad", "14:30");
    expect(screen.getByText(/^Every Sunday at 14:30, until you stop it\./)).toBeTruthy();
    give();
    await waitFor(() => expect(sendStep).toHaveBeenCalled());
    expect(sent()[1]).toMatchObject({ every: "week", weekday: 0, at: "14:30" });
  });

  it("is Baghdad's day and time for one task, never one that has passed", async () => {
    write("Tidy the inbox");
    fireEvent.click(screen.getByRole("button", { name: "Pick a time" }));
    pick("Day", "2099-05-04");
    pick("Time, Baghdad", "16:00");
    give();
    await waitFor(() => expect(sendStep).toHaveBeenCalled());
    expect(sent()[1]).toMatchObject({ due_at: "2099-05-04T13:00:00.000Z" });
    pick("Day", "2020-05-04");
    expect(screen.getByRole("button", { name: "Pick a later time" })).toHaveProperty("disabled", true);
    pick("Day", "");
    expect(screen.getByRole("button", { name: "Pick the time first" })).toHaveProperty("disabled", true);
  });
});

it("says on the button what is still missing", () => {
  expect(screen.getByRole("button", { name: "Write the task first" })).toHaveProperty("disabled", true);
});
