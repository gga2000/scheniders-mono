// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { UnfinishedSignup } from "@/lib/unfinished-signups";
import { UnfinishedSignupsView } from "./unfinished-signups-view";

const NOW = new Date("2026-12-31T12:00:00Z");
const person: UnfinishedSignup = {
  id: "0b2d2f2e-7c1a-4d1e-9a55-0f6d5c1b2a3e",
  phone: "07701234567",
  shop_name: "Layali",
  sells: ["perfume"],
  last_seen_at: "2026-12-31T09:00:00Z",
  messaged_at: null,
  messaged_by_email: null,
  came_back: false,
  tenant_id: null,
};
const onMark = vi.fn();
const show = (people: UnfinishedSignup[], takenOff: UnfinishedSignup | null = null) =>
  render(<UnfinishedSignupsView people={people} now={NOW} busy={false} failure={null} takenOff={takenOff} onMark={onMark} />);

afterEach(() => {
  cleanup();
  onMark.mockReset();
});

describe("the people who left the sign-up", () => {
  it("opens WhatsApp on their number with the message, and marks them messaged", () => {
    show([person]);
    const link = screen.getByRole("link", { name: "WhatsApp" });
    expect(link.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/9647701234567\?text=/);
    expect(decodeURIComponent(link.getAttribute("href") ?? "")).toContain(`signup?back=${person.id}`);
    fireEvent.click(link);
    expect(onMark).toHaveBeenCalledWith(person, "messaged");
  });

  it("takes someone off the list, and puts them back", () => {
    show([person]);
    fireEvent.click(screen.getByRole("button", { name: "Take Layali off the list" }));
    expect(onMark).toHaveBeenCalledWith(person, "dismissed");
    cleanup();
    show([], person);
    fireEvent.click(screen.getByRole("button", { name: "Put back" }));
    expect(onMark).toHaveBeenLastCalledWith(person, "restored");
  });

  it("leads to the shop of someone who came back, with nothing left to send", () => {
    show([{ ...person, messaged_at: "2026-12-31T10:00:00Z", came_back: true, tenant_id: "t1" }]);
    expect(screen.getByRole("link", { name: "Open the shop's page" }).getAttribute("href")).toBe("/merchants/t1");
    expect(screen.queryByRole("link", { name: /WhatsApp|Message/ })).toBeNull();
  });

  it("says when somebody would show here", () => {
    show([]);
    expect(screen.getByText("Nobody left halfway")).toBeTruthy();
  });
});
