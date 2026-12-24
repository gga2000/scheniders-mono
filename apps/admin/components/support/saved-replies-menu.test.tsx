// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const read = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock("@/hooks/use-saved-replies", () => ({ useSavedReplies: () => read.value }));
vi.mock("@/components/support/saved-replies-dialog", () => ({
  SavedRepliesDialog: ({ open }: { open: boolean }) => (open ? "the replies editor" : null),
}));

import { SavedRepliesMenu } from "./saved-replies-menu";

const reply = (id: string, title: string, body: string) => ({ id, title, body, position: 1, updated_at: "2026-11-18T00:00:00Z" });
const REPLIES = [
  reply("r1", "أسعار الخطط", "البداية 9,000 يا {name}"),
  reply("r2", "اشحن المحفظة", "من الإعدادات، الفوترة"),
  reply("r3", "Prime password", "Open Settings and type the new one"),
];

const onPick = vi.fn();
function openMenu() {
  render(createElement(SavedRepliesMenu, { fill: { name: "Ali Hasan", shop: "Kut", order: null }, onPick, onPicked: () => {} }));
  fireEvent.click(screen.getByRole("button", { name: "Replies" }));
}
const search = (value: string) => fireEvent.change(screen.getByLabelText("Search the saved replies"), { target: { value } });
const shown = () => screen.queryAllByRole("listitem").map((item) => item.querySelector("span")?.textContent);

beforeEach(() => {
  read.value = { data: REPLIES, isLoading: false };
});
afterEach(() => {
  cleanup();
  onPick.mockReset();
});

describe("SavedRepliesMenu", () => {
  it.each([
    ["a name typed without its hamza", "اسعار", ["أسعار الخطط"]],
    ["ta marbuta typed as ha", "المحفظه", ["اشحن المحفظة"]],
    ["a word of the text", "الاعدادات", ["اشحن المحفظة"]],
    ["English in any case", "PRIME new", ["Prime password"]],
    ["nothing typed", " ", ["أسعار الخطط", "اشحن المحفظة", "Prime password"]],
  ])("finds by %s", (_label, typed, found) => {
    openMenu();
    search(typed);
    expect(shown()).toEqual(found);
  });

  it("shows each reply as the merchant would read it, and gives those words when pressed", () => {
    openMenu();
    expect(screen.getByText("البداية 9,000 يا Ali")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /أسعار الخطط/ }));
    expect(onPick).toHaveBeenCalledWith("البداية 9,000 يا Ali");
    expect(screen.queryByLabelText("Search the saved replies")).toBeNull();
  });

  it("says when no reply has the word, and starts a new search each time it opens", () => {
    openMenu();
    search("refund");
    expect(screen.getByText('No reply has "refund"')).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Edit replies" }));
    expect(screen.getByText("the replies editor")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Replies" }));
    expect(shown()).toHaveLength(3);
  });

  it("offers to write the first one when there are none", () => {
    read.value = { data: [], isLoading: false };
    openMenu();
    expect(screen.getByText("No saved replies yet")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add a saved reply" })).toBeTruthy();
  });

  it("says a failed read, not that there are none", () => {
    read.value = { data: undefined, isLoading: false, isLoadingError: true, error: new Error("500"), refetch: vi.fn() };
    openMenu();
    expect(screen.getByText(/Could not load the saved replies/)).toBeTruthy();
    expect(screen.queryByText("No saved replies yet")).toBeNull();
  });
});
