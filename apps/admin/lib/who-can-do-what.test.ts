import { describe, expect, it } from "vitest";
import { ACTION_GROUPS, ACTION_WORDS, actionRows } from "./who-can-do-what";
import { hasPermission } from "./admin-permissions";

describe("who can do what", () => {
  it("shows every action once, in a group that exists", () => {
    const rows = actionRows();
    const shown = rows.flatMap((r) => r.actions);
    expect(shown).toHaveLength(Object.keys(ACTION_WORDS).length);
    expect(new Set(shown).size).toBe(shown.length);
    expect(rows.map((r) => r.group)).toEqual([...ACTION_GROUPS]);
    expect(rows.every((r) => r.actions.length > 0)).toBe(true);
  });

  it("keeps trial days, extra store orders and access changes for super admins only (Ali, 16 Dec)", () => {
    expect(hasPermission("super_admin", "extend_trial")).toBe(true);
    expect(hasPermission("support_staff", "extend_trial")).toBe(false);
    expect(hasPermission("support_staff", "manage_admins")).toBe(false);
  });

  it("gives a super admin every action", () => {
    for (const action of actionRows().flatMap((r) => r.actions)) {
      expect(hasPermission("super_admin", action), action).toBe(true);
    }
  });
});
