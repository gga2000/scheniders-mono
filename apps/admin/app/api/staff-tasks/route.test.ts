import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

/* Tasks from Ali on My work: give (super admin), tick off, take back. */

const ALI = "11111111-1111-4111-8111-111111111111";
const NOOR = "22222222-2222-4222-8222-222222222222";
const TASK = "33333333-3333-4333-8333-333333333333";
let allowed: boolean;
let calls: Array<{ name: string; args: unknown }>;
let answer: { data: unknown; error: { code?: string; message: string } | null };

vi.mock("@/lib/api-auth", () => ({
  requireAdminPermission: async () => (allowed ? { user: { id: ALI }, role: "super_admin" } : NextResponse.json({ error: "no" }, { status: 403 })),
  requireAdminFromRequest: async () => ({ user: { id: NOOR }, role: "support_staff" }),
}));
vi.mock("@/lib/admin-supabase", () => ({
  createAdminClient: () => ({
    rpc: async (name: string, args: unknown) => {
      calls.push({ name, args });
      return answer;
    },
  }),
}));

const { POST } = await import("./route");
const { PATCH, DELETE } = await import("./[id]/route");
const req = (method: string, body?: unknown) =>
  new NextRequest("http://admin.test/api/staff-tasks", { method, body: body === undefined ? undefined : JSON.stringify(body) });
const params = { params: Promise.resolve({ id: TASK }) };

beforeEach(() => {
  allowed = true;
  calls = [];
  answer = { data: { id: TASK }, error: null };
});

describe("POST /api/staff-tasks", () => {
  it("gives the task as the signed-in super admin, never a giver the browser names", async () => {
    const res = await POST(req("POST", { to: NOOR, title: " Call Lamsa ", by: NOOR }));
    expect(res.status).toBe(200);
    expect(calls).toEqual([
      { name: "admin_staff_task_add", args: { _by: ALI, _to: NOOR, _title: "Call Lamsa", _note: null, _tenant: null, _due: null } },
    ]);
  });

  it("refuses without the permission, before the database", async () => {
    allowed = false;
    expect((await POST(req("POST", { to: NOOR, title: "x" }))).status).toBe(403);
    expect(calls).toEqual([]);
  });

  it("refuses empty words and says the database's refusals in plain words", async () => {
    expect((await POST(req("POST", { to: NOOR, title: "  " }))).status).toBe(400);
    answer = { data: null, error: { message: "task_person_not_found" } };
    const res = await POST(req("POST", { to: NOOR, title: "x" }));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "That person is not on the team any more." });
  });
});

describe("PATCH and DELETE /api/staff-tasks/[id]", () => {
  it("ticks a task off as the signed-in person", async () => {
    expect((await PATCH(req("PATCH", { done: true }), params)).status).toBe(200);
    expect(calls).toEqual([{ name: "admin_staff_task_done", args: { _admin: NOOR, _task: TASK, _done: true } }]);
  });

  it("answers 403 when the task is someone else's", async () => {
    answer = { data: null, error: { message: "task_not_yours" } };
    expect((await PATCH(req("PATCH", { done: true }), params)).status).toBe(403);
  });

  it("takes a task back only with the permission", async () => {
    expect((await DELETE(req("DELETE"), params)).status).toBe(200);
    expect(calls.at(-1)).toEqual({ name: "admin_staff_task_cancel", args: { _admin: ALI, _task: TASK } });
    allowed = false;
    calls = [];
    expect((await DELETE(req("DELETE"), params)).status).toBe(403);
    expect(calls).toEqual([]);
  });
});
