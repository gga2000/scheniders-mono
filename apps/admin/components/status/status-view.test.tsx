// @vitest-environment jsdom
import { createElement, type ComponentProps } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sampleStatus } from "@/components/preview/status-sample";
import { ConsoleLangProvider, type ConsoleLang } from "@/lib/console-lang";
import type { CheckDetail, Part, PartState } from "@/lib/system-status";
import type { StatusAnswer } from "@/lib/system-status-board";
import { StatusView } from "./status-view";

const push = vi.hoisted(() => ({ state: "on", busy: false, turnOn: vi.fn(), turnOff: vi.fn() }));
vi.mock("@/hooks/use-support-push", () => ({ useSupportPush: () => push }));
const said = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: said }));

const NOW = Date.parse("2026-12-25T10:00:00Z");
const onSwitch = vi.fn();
const onSend = vi.fn();
const ADMIN: NonNullable<ComponentProps<typeof StatusView>["admin"]> = {
  switchPart: { onSwitch, switching: false },
  testAlert: { onSend, sending: false, result: null },
  pageOpens: { summary: null, failed: false },
};

/** The sample board with one part as the check found it. */
function withPart(part: Part, state: PartState, detail: CheckDetail): StatusAnswer {
  const answer = sampleStatus(NOW, "en");
  return { ...answer, board: { ...answer.board, parts: answer.board.parts.map((row) => (row.part === part ? { ...row, state, detail } : row)) } };
}

const draw = (props: Partial<ComponentProps<typeof StatusView>> = {}, lang: ConsoleLang = "en") =>
  render(createElement(ConsoleLangProvider, { lang, children: createElement(StatusView, { answer: sampleStatus(NOW, lang), nowMs: NOW, admin: ADMIN, ...props }) }));

const row = (name: string) => {
  const found = screen.getAllByText(name).map((el) => el.closest("li")).find((li) => li?.querySelector("[role=img]"));
  if (!found) throw new Error(`no row for ${name}`);
  return within(found);
};

beforeEach(() => {
  for (const mock of [onSwitch, onSend, push.turnOn, push.turnOff, said.success, said.error]) mock.mockReset();
  push.state = "on";
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("a part that stopped", () => {
  it("says what it means and what to do on its own row, and nothing under a running part", () => {
    draw();
    const prime = row("Prime courier link");
    expect(prime.getByText("Not working")).toBeTruthy();
    expect(prime.getByText("Prime refuses our login")).toBeTruthy();
    expect(prime.getByText(/New parcels do not reach Prime/)).toBeTruthy();
    expect(row("Orders coming in").queryByText("What to do")).toBeNull();
  });

  it("numbers the steps when there is more than one, each with its own button and the names it needs", async () => {
    const copied = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: copied } });
    draw();
    const steps = Array.from(row("Prime courier link").getByTestId("part-help").querySelectorAll<HTMLElement>("ol > li"));
    expect(steps.map((step) => step.textContent?.slice(0, 2))).toEqual(["1.", "2.", "3."]);
    expect(steps.map((step) => within(step).queryByRole("link", { name: "Open Vercel" }) !== null)).toEqual([false, true, false]);
    const names = within(steps[1] ?? document.body).getAllByRole("listitem");
    expect(names.map((name) => name.textContent)).toEqual(["PRIME_SYSTEM_CODE", "PRIME_PASSWORD", "PRIME_INITIAL_TOKEN"]);
    fireEvent.click(screen.getByRole("button", { name: "Copy PRIME_PASSWORD" }));
    await screen.findByRole("button", { name: "Copied" });
    expect(copied).toHaveBeenCalledWith("PRIME_PASSWORD");
    expect(within(row("Receipts queue").getByTestId("part-help")).queryByRole("listitem")).toBeNull();
  });

  it("says short that a store takes no order, and why under what it means", () => {
    draw({ answer: withPart("store", "down", { code: "store_no_checkout", error: "P0001 boom" }) });
    const store = row("Store pages");
    expect(store.getByText("opens but takes no order")).toBeTruthy();
    expect(within(store.getByTestId("part-help")).getByText("The fault: P0001 boom")).toBeTruthy();
    expect(store.getByRole("link", { name: "Open the demo store" }).getAttribute("target")).toBe("_blank");
  });

  it("opens the receipts from the receipts row", () => {
    draw();
    expect(row("Receipts queue").getByRole("link", { name: "Open the receipts" }).getAttribute("href")).toBe("/payments");
  });

  it("gives staff the words for a merchant, never a super admin's step", () => {
    draw({ admin: undefined });
    expect(row("Prime courier link").getByText(/say we are working on it/)).toBeTruthy();
    expect(screen.queryByText(/Vercel/)).toBeNull();
    expect(screen.queryByText("Stop watching a part")).toBeNull();
  });

  it("names each stopped job on the hourly jobs row, with what it said", () => {
    draw({
      answer: withPart("hourly_jobs", "down", { code: "jobs_failed", problems: 1, first: "The pause lift", job: "lift-ended-pauses" }),
      jobs: [{ job: "lift-ended-pauses", problem: "failed", last_run: "2026-12-25T09:00:00Z", message: "deadlock detected" }],
    });
    const jobs = row("Hourly jobs");
    expect(jobs.getByText("The pause lift did not run")).toBeTruthy();
    expect(jobs.getByText(/failed at .*It said: deadlock detected/)).toBeTruthy();
  });

  it("puts what needs someone first, the rest in the page's own order", () => {
    draw();
    const names = Array.from(document.querySelectorAll("[id^=part-] > p:first-child"), (el) => el.textContent);
    expect(names.slice(0, 4)).toEqual(["Prime courier link", "Receipts queue", "Orders coming in", "Store pages"]);
  });

  it("counts an amber part beside the red one in the band", () => {
    draw();
    expect(screen.getByText("1 part needs you")).toBeTruthy();
    expect(screen.getByText("1 more needs a look")).toBeTruthy();
  });

  it("says how long ago the last order came, in whole words", () => {
    draw();
    expect(screen.getByText("4 min ago").closest("[title]")?.getAttribute("title")).toBe("4 min ago");
    expect(screen.getByText("in any shop")).toBeTruthy();
    cleanup();
    draw({}, "ar");
    expect(screen.getByText("قبل 4 دقايق").closest("[title]")?.getAttribute("title")).toBe("قبل 4 دقايق");
    expect(screen.getByText("بأي متجر")).toBeTruthy();
    cleanup();
    const quiet = sampleStatus(NOW, "en");
    draw({ answer: { ...quiet, orders: { ...quiet.orders, last_order_at: null } } });
    expect(screen.getByText("none in 29 days")).toBeTruthy();
  });
});

describe("parts we do not watch", () => {
  it("says the part itself keeps working, and asks for the part first", () => {
    draw();
    expect(screen.getByText(/The part keeps working/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pick a part first" })).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByRole("combobox", { name: "Pick a part" }), { target: { value: "store" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Why, in a few words" }), { target: { value: " moving servers " } });
    fireEvent.click(screen.getByRole("button", { name: "Stop watching it" }));
    expect(onSwitch).toHaveBeenCalledWith("store", true, "moving servers");
  });

  it("watches a part again with one press", () => {
    draw({}, "ar");
    fireEvent.click(screen.getByRole("button", { name: "ارجع راقبه" }));
    expect(onSwitch).toHaveBeenCalledWith("whatsapp", false, "");
  });
});

describe("who gets the alert", () => {
  it("keeps the test ring and this device apart, each with its own button", async () => {
    push.turnOff.mockResolvedValue(undefined);
    draw();
    const ring = within(screen.getByText("Super admins, on the phone").closest("li") ?? document.body);
    fireEvent.click(ring.getByRole("button", { name: "Send all super admins a test" }));
    expect(onSend).toHaveBeenCalledOnce();
    const device = within(screen.getByText("This device").closest("li") ?? document.body);
    expect(device.getByText("Alerts are on.")).toBeTruthy();
    fireEvent.click(device.getByRole("button", { name: "Turn off alerts" }));
    await vi.waitFor(() => expect(said.success).toHaveBeenCalledWith("Alerts off on this device."));
  });

  it("says where to turn alerts on when this browser cannot get them", () => {
    push.state = "unsupported";
    draw();
    // One sentence for a computer, one for the phone itself.
    expect(screen.getByText(/Open this page on your phone, add it to the home screen/).className).toContain("pointer-coarse:hidden");
    expect(screen.getByText(/Add this page to your home screen, open it from there/).className).toContain("hidden pointer-coarse:inline");
    expect(screen.queryByRole("button", { name: /Turn o(n|ff) alerts/ })).toBeNull();
  });

  it("never says alerts are on when the browser's question was closed or refused", async () => {
    push.state = "off";
    push.turnOn.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    draw();
    const press = () => fireEvent.click(screen.getByRole("button", { name: "Turn on alerts" }));
    press();
    await Promise.resolve();
    expect(said.success).not.toHaveBeenCalled();
    press();
    await vi.waitFor(() => expect(said.success).toHaveBeenCalledWith("Alerts on for this device."));
  });
});
