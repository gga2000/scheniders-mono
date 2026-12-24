import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const updates: Array<Record<string, unknown>> = [];
let deactivateError: { message: string } | null = null;

vi.mock("@/lib/api-auth", () => ({
  requireBearerAdmin: vi.fn(),
  requireAdminPermission: async () => ({ user: { id: "a", email: "a@b.co" }, role: "super_admin" }),
}));
vi.mock("@/lib/activity-logger", () => ({ logAdminAction: vi.fn() }));
vi.mock("@/lib/admin-supabase", () => ({
  createAdminClient: () => ({
    from: () => ({
      update: (values: Record<string, unknown>) => {
        updates.push(values);
        return {
          neq: async () => ({ error: deactivateError }),
          eq: () => ({ select: () => ({ single: async () => ({ data: { id: "plan-2", ...values }, error: null }) }) }),
        };
      },
    }),
  }),
}));

import { POST } from "./route";

const activate = () =>
  POST(new NextRequest("http://admin.test/api/team/commissions", { method: "POST", body: JSON.stringify({ id: "plan-2", is_active: true }) }));

afterEach(() => {
  updates.length = 0;
  deactivateError = null;
  vi.restoreAllMocks();
});

it("switches the other plans off, then this one on", async () => {
  expect((await activate()).status).toBe(200);
  expect(updates.map((u) => u.is_active)).toEqual([false, true]);
});

it("does not activate a second plan when the others could not be switched off", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  deactivateError = { message: "timeout" };
  expect((await activate()).status).toBe(500);
  expect(updates.map((u) => u.is_active)).toEqual([false]);
});
