// @vitest-environment jsdom
// Call after call (Ali's board, idea 2): saving a call opens the next shop of
// the list the window was opened from, and nothing else ever moves it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConsoleLangProvider } from "@/lib/console-lang";
import { roundCount, useShopWindow } from "@/store/use-shop-window";

const sent = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock("@/lib/send-json", () => ({ postJson: sent.post }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { LogCallForm, type CallRoundSteps } from "./log-call-form";
import { ShopWindowRound } from "./shop-window-round";

const store = () => useShopWindow.getState();

beforeEach(() => {
  store().close();
  store().setQueue(["a", "b", "c", "d"]);
  sent.post.mockReset();
});
afterEach(cleanup);

describe("a round down the list", () => {
  it("keeps the order it started with while the list behind it changes", () => {
    store().open("b");
    store().startRound();
    store().setQueue(["b", "d", "a"]);
    store().countCall("b");
    store().nextInRound("b");
    expect(store()).toMatchObject({ shopId: "c", startForm: "call" });
    store().nextInRound("c");
    expect(store().shopId).toBe("d");
  });

  it("counts each called shop once, and the shops after this one", () => {
    store().open("a");
    store().startRound();
    store().countCall("a");
    store().countCall("a");
    store().nextInRound("a");
    const round = store().round;
    expect(round && roundCount(round, "b")).toEqual({ called: 1, left: 2, share: 1 / 3 });
  });

  it("finishes after the last shop, and stays on it", () => {
    store().open("c");
    store().startRound();
    store().countCall("c");
    store().nextInRound("c");
    store().nextInRound("d");
    expect(store()).toMatchObject({ shopId: "d", round: { finished: true, called: ["c"] } });
  });

  it("does not start for a shop opened by an address, the last of a list, or one the list does not hold", () => {
    store().openAlone("a");
    store().startRound();
    expect(store().round).toBeNull();
    for (const id of ["d", "z"]) {
      store().open(id);
      store().startRound();
      expect(store().round).toBeNull();
    }
  });

  it("does not open the window again, or move another shop, for an answer that comes late", () => {
    store().open("a");
    store().startRound();
    store().close();
    store().nextInRound("a");
    expect(store()).toMatchObject({ shopId: null, round: null });
    store().open("b");
    store().startRound();
    store().nextInRound("a");
    expect(store().shopId).toBe("b");
  });

  it("goes on with the call form when Next shop is pressed, and ends on a shop outside it", () => {
    store().open("a");
    store().startRound();
    store().open("b");
    expect(store()).toMatchObject({ startForm: "call", round: { start: 0 } });
    store().open("z");
    expect(store()).toMatchObject({ startForm: null, round: null });
  });
});

function show(round: CallRoundSteps | null, onDone = vi.fn(), renewalTopic: string | null = null) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ConsoleLangProvider lang="en">
        <LogCallForm shopId="a" shopName="Shop" recent={null} promised={null} renewalTopic={renewalTopic} now={new Date("2026-12-24T09:00:00Z")} round={round} onDone={onDone} />
      </ConsoleLangProvider>
    </QueryClientProvider>,
  );
  return onDone;
}
const steps = (over: Partial<CallRoundSteps> = {}): CallRoundSteps => ({ last: false, noPhone: false, onSkip: vi.fn(), ...over });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("a shop that turned its renewal off", () => {
  it("says why before the call, and what each answer does to that call", () => {
    show(null, vi.fn(), "renewal_price");
    expect(screen.getByTestId("call-renewal").textContent).toContain("Turned renewal off: the price");
    const after: Array<[string, string]> = [
      ["Answered", "This also closes the call about their renewal."],
      ["No answer", "The call about their renewal comes back in 3 hours."],
      ["Call later", "The call about their renewal moves to that time."],
    ];
    for (const [answer, words] of after) {
      fireEvent.click(screen.getByRole("radio", { name: answer }));
      expect(screen.getByText(words)).toBeTruthy();
    }
  });
});

describe("the call form in a round", () => {
  it("asks for the next shop only once the save worked", async () => {
    let answer: (value: unknown) => void = () => undefined;
    sent.post.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const onDone = show(steps());
    fireEvent.click(screen.getByRole("radio", { name: "Answered" }));
    press("Save, next shop");
    await waitFor(() => expect(sent.post).toHaveBeenCalledTimes(1));
    expect(onDone).not.toHaveBeenCalled();
    answer({ success: true });
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(true));
  });

  it("keeps the shop, the note and the pick when the save fails, and says so", async () => {
    sent.post.mockRejectedValue(new Error("The call was not logged."));
    const onDone = show(steps());
    fireEvent.click(screen.getByRole("radio", { name: "No answer" }));
    fireEvent.change(screen.getByLabelText("Call note"), { target: { value: "asked for prices" } });
    press("Save, next shop");
    expect((await screen.findByRole("alert")).textContent).toBe("The call was not logged.");
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Call note").value).toBe("asked for prices");
    expect(screen.getByRole("radio", { name: "No answer" }).getAttribute("aria-checked")).toBe("true");
  });

  it("saves and stays, for whoever stops here", async () => {
    sent.post.mockResolvedValue({ success: true });
    const onDone = show(steps());
    fireEvent.click(screen.getByRole("radio", { name: "Answered" }));
    press("Save, stay here");
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(false));
  });

  it("offers a skip for a shop with no phone, and never drops a typed note with it", () => {
    const round = steps({ noPhone: true });
    show(round);
    expect(screen.getByText(/No mobile number/)).toBeTruthy();
    press("Skip this shop");
    expect(round.onSkip).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText("Call note"), { target: { value: "x" } });
    press("Skip this shop");
    expect(round.onSkip).toHaveBeenCalledTimes(1);
  });

  it("says on the save button what is still to pick", () => {
    show(null);
    expect(screen.getByRole("button", { name: "Pick what happened first" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("radio", { name: "Call later" }));
    expect(screen.getByRole("button", { name: "Pick when to call back" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Tomorrow 10:00" }));
    expect(screen.getByRole("button", { name: "Save the call" })).toHaveProperty("disabled", false);
  });

  it("looks as before without a round", () => {
    show(null);
    expect(screen.queryByRole("button", { name: /next shop|Skip/ })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "No answer" }));
    expect(screen.getByRole("button", { name: "Save the call" })).toHaveProperty("disabled", false);
  });
});

describe("the round's band", () => {
  const band = (called: string[], finished: boolean, shopId: string, lang: "ar" | "en" = "en") =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ConsoleLangProvider lang={lang}>
          <ShopWindowRound round={{ order: ["a", "b", "c"], start: 0, called, finished }} shopId={shopId} />
        </ConsoleLangProvider>
      </QueryClientProvider>,
    );

  it("says how many were called and how many are left", () => {
    band(["a"], false, "b");
    expect(screen.getByRole("status").textContent).toBe("1 called, 1 left");
  });

  it("says the round is finished with the count, and the shops nobody called", () => {
    band(["a", "b"], true, "c");
    expect(screen.getByRole("status").textContent).toBe("Round finished: 2 called, 1 not called");
  });

  it("speaks Arabic", () => {
    band(["a"], false, "b", "ar");
    expect(screen.getByRole("status").textContent).toBe("اتصلت بـ 1، باقي 1");
  });
});
