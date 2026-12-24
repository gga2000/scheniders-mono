// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { AdminEmployee } from "@/types/leads";
import { TeamLeaderboard } from "./team-leaderboard";

/*
 * TEAM-2: a second click on a column turned the podium round, so the person
 * with the fewest leads stood on "1st" with rank 1.
 */
const person = (name: string, leads: number, converted: number): AdminEmployee => ({
  id: name,
  email: `${name}@example.com`,
  display_name: name,
  avatar_url: null,
  role: "support_staff",
  is_active: true,
  last_login_at: null,
  leads_added: leads,
  leads_converted: converted,
  stores_built: 0,
  total_actions: 0,
  commission_earned: 0,
  commission_pending: 0,
  achievements: [],
});
const TEAM = [person("Noor", 128, 1), person("Karrar", 40, 9), person("Zainab", 12, 4), person("Ali", 3, 2)];

afterEach(cleanup);

const ranks = () => screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell").slice(0, 1)[0].textContent + " " + within(row).getByTitle(/^[A-Z]\w+$/).textContent);
const first = () => screen.getByText("1st").closest("a")?.textContent;

describe("the leaderboard", () => {
  it("keeps the best on first place when the rows turn round", () => {
    render(createElement(TeamLeaderboard, { employees: TEAM }));
    fireEvent.click(screen.getByRole("button", { name: "Leads added" }));
    expect(ranks()[0]).toBe("1 Noor");
    fireEvent.click(screen.getByRole("button", { name: "Leads added" }));
    expect(ranks()).toEqual(["4 Ali", "3 Zainab", "2 Karrar", "1 Noor"]);
    expect(first()).toContain("Noor");
  });

  it("says the number it ranks by", () => {
    render(createElement(TeamLeaderboard, { employees: TEAM }));
    expect(first()).toContain("9 leads converted");
    fireEvent.click(screen.getByRole("button", { name: "Leads added" }));
    expect(first()).toContain("128 leads added");
  });
});
