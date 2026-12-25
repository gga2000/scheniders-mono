// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ConsoleLangProvider, type ConsoleLang } from "@/lib/console-lang";
import type { MyWork } from "@/lib/my-work";
import { SAMPLE_WORK } from "./my-work-sample";
import { MyWorkView, type MyWorkViewProps } from "./my-work-view";

/*
 * My work after the audit of 25 Dec: a call starts with "Call" on every row,
 * colour says how soon and never which kind, what nobody took is named, and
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
const chip = (label: string) => within(within(list()).getByRole("banner", { hidden: true })).getByText(label).parentElement as HTMLElement;
/** A line's words with its non-breaking spaces read as plain ones. */
const words = (el: Element | null) => (el?.textContent ?? "").replace(/\u00a0/g, " ");

describe("the rows", () => {
  it("starts every call with Call, and a new shop's with its own desk", () => {
    page();
    const calls = within(list()).getAllByRole("link", { name: "Call" });
    expect(calls.map((a) => a.getAttribute("href"))).toEqual(["tel:+9647700000001", "tel:+9647700000003"]);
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

  it("opens a shop in the window when the page has one", () => {
    const onOpenShop = vi.fn();
    page({}, { onOpenShop });
    fireEvent.click(within(group("Late calls")).getByRole("button", { name: "Open shop" }));
    expect(onOpenShop).toHaveBeenCalledWith(SAMPLE_WORK.calls.items[0].tenant_id);
  });
});

describe("colour", () => {
  const RED = "bg-red-100";
  const [late, welcome] = SAMPLE_WORK.calls.items;
  const [stopped, , ending] = SAMPLE_WORK.shops.items;

  it("leaves chats and receipts grey: that they wait is no fault", () => {
    page();
    for (const label of ["Chats", "Receipts"]) expect(chip(label).className).toContain("bg-foreground/10");
  });

  it("turns a count red only when all of it is late or stopped", () => {
    page({ calls: { count: 2, late: 1, unowned: 0, items: [late, welcome] }, shops: { count: 2, items: [stopped, ending] } });
    expect(chip("Calls").className).not.toContain(RED);
    expect(chip("Shops in trouble").className).not.toContain(RED);
    cleanup();
    page({ calls: { count: 1, late: 1, unowned: 0, items: [late] }, shops: { count: 1, items: [stopped] } });
    expect(chip("Calls").className).toContain(RED);
    expect(chip("Shops in trouble").className).toContain(RED);
  });

  it("is quiet about a kind with nothing in it", () => {
    page({ calls: { count: 0, late: 0, unowned: 0, items: [] }, shops: { count: 0, items: [] } });
    for (const label of ["Calls", "Shops in trouble"]) expect(chip(label).className).toContain("bg-foreground/5");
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
