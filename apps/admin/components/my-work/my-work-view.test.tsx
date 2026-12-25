// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ConsoleLangProvider, type ConsoleLang } from "@/lib/console-lang";
import type { MyWork } from "@/lib/my-work";
import { SAMPLE_WORK } from "./my-work-sample";
import { MyWorkView, type MyWorkViewProps } from "./my-work-view";

/*
 * My work after the audit of 25 Dec: a call starts with "Call" on every row,
 * red means late or stopped and nothing else, what nobody took is named, and
 * the day's done work is one list.
 */

beforeAll(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() });
});
afterEach(cleanup);

const NOOR = SAMPLE_WORK.team[0].id;

function page(over: Partial<MyWork> = {}, props: Partial<MyWorkViewProps> = {}, lang: ConsoleLang = "en") {
  const work = { ...SAMPLE_WORK, ...over };
  render(
    <ConsoleLangProvider lang={lang}>
      <MyWorkView work={work} now={new Date(work.now)} own personId={NOOR} {...props} />
    </ConsoleLangProvider>,
  );
}

const list = () => screen.getByRole("region", { name: /My list today|شغلي اليوم/ });
const group = (name: string) => within(list()).getByRole("region", { name });
const chip = (label: string) => within(within(list()).getByRole("banner", { hidden: true })).getByTitle(label);
const hasDot = (label: string) => within(chip(label)).queryByText("some need you first") !== null;
/** A line's words with its non-breaking spaces read as plain ones. */
const words = (el: Element | null) => (el?.textContent ?? "").replace(/\u00a0/g, " ");

describe("the rows", () => {
  it("starts every call with Call, and a new shop's with its own desk", () => {
    page();
    const calls = within(list()).getAllByRole("link", { name: "Call" });
    // The first is on the task about the late call's shop: one call covers both.
    expect(calls.map((a) => a.getAttribute("href"))).toEqual(["tel:+9647700000001", "tel:+9647700000001", "tel:+9647700000003"]);
    const welcome = within(group("Calls today")).getByRole("link", { name: "Call and set up" });
    expect(welcome.getAttribute("href")).toBe(`/setup?shop=${SAMPLE_WORK.calls.items[1].tenant_id}`);
  });

  it("has no Call button for a shop without a phone, but still opens the shop", () => {
    const [late] = SAMPLE_WORK.calls.items;
    page({ calls: { ...SAMPLE_WORK.calls, count: 1, items: [{ ...late, phone: null }] } });
    const rows = within(group("Late calls"));
    expect(rows.queryByRole("link", { name: "Call" })).toBeNull();
    expect(rows.getByRole("link", { name: "Open shop" }).getAttribute("href")).toBe(`/merchants/${late.tenant_id}`);
  });

  it("says how the last call went before when it was", () => {
    page();
    expect(words(group("Late calls").querySelector("li"))).toContain("Trial ends tomorrow 11:00 · last call: no answer, yesterday");
    cleanup();
    page({}, {}, "ar");
    expect(words(group("اتصالات متأخرة").querySelector("li"))).toContain("التجربة تخلص باجر 11:00 · آخر اتصال: ما رد، البارحة");
  });

  it("says on both rows that one call covers a task and a call of the same shop", () => {
    page();
    expect(within(group("Tasks for you")).getByText("Also on the call list: one call covers both.")).toBeTruthy();
    expect(within(group("Late calls")).getByText("One call also covers the task from Ali.")).toBeTruthy();
    expect(within(group("Calls today")).queryByText(/covers/)).toBeNull();
  });

  it("sends a task about a new shop to its set-up call, without a Call button of its own", () => {
    const [, welcome] = SAMPLE_WORK.calls.items;
    const [task] = SAMPLE_WORK.tasks.open;
    page({ tasks: { ...SAMPLE_WORK.tasks, open: [{ ...task, tenant_id: welcome.tenant_id }] } });
    const row = within(group("Tasks for you"));
    expect(row.getByText(/one call covers both/)).toBeTruthy();
    expect(row.queryByRole("link", { name: "Call" })).toBeNull();
  });

  it("marks what nobody took, and says nothing on the person's own", () => {
    page();
    const free = (name: string) =>
      within(group(name))
        .getAllByRole("listitem")
        .map((row) => within(row).queryByText("Free to take") !== null);
    expect(free("Chats waiting")).toEqual([false, true]);
    expect(free("Receipts to check")).toEqual([false, true]);
  });

  it("puts the calls of shops nobody looks after right under the calls, not above what is late", () => {
    page();
    const line = within(list()).getByText(/2 more calls are for shops nobody looks after/);
    expect(line.previousElementSibling).toBe(group("Calls today"));
    expect(line.nextElementSibling).toBe(group("Shops in trouble"));
    cleanup();
    page({ calls: { count: 0, late: 0, unowned: 1, items: [] } });
    expect(within(list()).getByText(/1 more call is for a shop nobody looks after/)).toBeTruthy();
  });

  it("opens a shop in the window when the page has one", () => {
    const onOpenShop = vi.fn();
    page({}, { onOpenShop });
    fireEvent.click(within(group("Late calls")).getByRole("button", { name: "Open shop" }));
    expect(onOpenShop).toHaveBeenCalledWith(SAMPLE_WORK.calls.items[0].tenant_id);
  });
});

describe("colour", () => {
  const [, welcome] = SAMPLE_WORK.calls.items;
  const [, , ending] = SAMPLE_WORK.shops.items;
  const [, freshChat] = SAMPLE_WORK.chats.items;

  it("counts as late on top every row that is red for its time", () => {
    page();
    // A task, a call, a chat of 42 minutes and a receipt of 25.
    expect(screen.getByText("4 late: start with those")).toBeTruthy();
    for (const label of ["Tasks", "Calls", "Chats", "Receipts", "Shops in trouble"]) expect(hasDot(label), label).toBe(true);
  });

  it("puts a dot on a count only when a red row stands among them", () => {
    page({
      calls: { count: 1, late: 0, unowned: 0, items: [welcome] },
      chats: { count: 1, items: [freshChat] },
      receipts: { ...SAMPLE_WORK.receipts, count: 0, items: [] },
      shops: { count: 1, items: [ending] },
    });
    expect(["Tasks", "Calls", "Chats", "Receipts", "Shops in trouble"].filter(hasDot)).toEqual(["Tasks"]);
    expect(screen.getByText("1 late: start with that one")).toBeTruthy();
  });

  it("keeps the filled label for what is late, words for the rest", () => {
    page();
    const waits = within(group("Chats waiting")).getAllByText(/ min$/).map((el) => el.parentElement?.className ?? "");
    expect(waits.map((look) => look.includes("bg-red-500/15"))).toEqual([true, false]);
    expect(waits[1]).not.toMatch(/\bbg-/);
  });
});

describe("the team", () => {
  it("names the chats and receipts nobody took, so the counts add up", () => {
    page();
    const team = screen.getByRole("region", { name: "Team today" });
    const free = within(team).getByText("Free to take").closest("li") as HTMLElement;
    expect(within(free).getByTitle("1 chat")).toBeTruthy();
    expect(within(free).getByTitle("1 receipt")).toBeTruthy();
  });

  it("gives a task only where the page lets it", () => {
    page();
    expect(screen.queryByRole("button", { name: "Give Karrar a task" })).toBeNull();
    cleanup();
    const onGiveTask = vi.fn();
    page({}, { onGiveTask });
    fireEvent.click(screen.getByRole("button", { name: "Give Karrar a task" }));
    expect(onGiveTask).toHaveBeenCalledWith(SAMPLE_WORK.team[1].id);
  });
});

describe("what is done", () => {
  it("is one list: a ticked task stands there once and can be put back", () => {
    const onTickTask = vi.fn();
    page({}, { onTickTask });
    const done = within(screen.getByRole("region", { name: "Done today" }));
    expect(done.getAllByText(/Answer the chats from last night/)).toHaveLength(1);
    expect(done.getAllByRole("listitem")).toHaveLength(SAMPLE_WORK.done.count);
    fireEvent.click(done.getByRole("checkbox", { name: "Put it back on the list" }));
    expect(onTickTask).toHaveBeenCalledWith(SAMPLE_WORK.tasks.done[0].id, false);
  });

  it("talks to the person as you, and about a colleague by what they did", () => {
    page({}, {}, "ar");
    expect(screen.getByText("رديت على محادثة")).toBeTruthy();
    cleanup();
    page({}, { own: false }, "ar");
    expect(screen.getByText("رد على محادثة")).toBeTruthy();
  });
});

describe("nothing left", () => {
  it("says so instead of an empty card", () => {
    page({
      calls: { count: 0, late: 0, unowned: 0, items: [] },
      chats: { count: 0, items: [] },
      shops: { count: 0, items: [] },
      receipts: { count: 0, mine: 0, again: 0, items: [] },
      tasks: { ...SAMPLE_WORK.tasks, open: [] },
    });
    expect(within(list()).getByText("Nothing waiting on you")).toBeTruthy();
    expect(screen.getByText("All clear today")).toBeTruthy();
  });
});
