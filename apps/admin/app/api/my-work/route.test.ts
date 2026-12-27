import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/* My work (package 4, idea 10): everyone reads their own day; only a super admin names someone else. */

const ME = "11111111-1111-4111-8111-111111111111";
const NOOR = "22222222-2222-4222-8222-222222222222";
let role: "super_admin" | "support_staff";
let calls: Array<{ name: string; args: unknown }>;
let answer: { data: unknown; error: { message: string } | null };
let tasksAnswer: { data: unknown; error: { message: string } | null };

vi.mock("@/lib/api-auth", () => ({
  requireAdminFromRequest: async () => ({ user: { id: ME }, role }),
}));
vi.mock("@/lib/admin-supabase", () => ({
  createAdminClient: () => ({
    rpc: async (name: string, args: unknown) => {
      calls.push({ name, args });
      if (name === "admin_staff_tasks") return tasksAnswer;
      return answer;
    },
    // Two devices of one person count once.
    from: () => ({ select: async () => ({ data: [{ admin_user_id: ME }, { admin_user_id: ME }], error: null }) }),
  }),
}));

const empty = (person: { id: string; name: string; role: string } | null) => ({
  now: "2026-12-16T09:00:00Z",
  day_start: "2026-12-15T21:00:00Z",
  person,
  calls: { count: 0, late: 0, unowned: 0, items: [] },
  chats: { count: 0, items: [] },
  shops: { count: 0, items: [] },
  receipts: { count: 0, mine: 0, again: 0, items: [] },
  done: { count: 0, items: [] },
  team: [],
});

const { GET } = await import("./route");
const open = (query = "") => GET(new NextRequest(`http://admin.test/api/my-work${query}`));

beforeEach(() => {
  role = "support_staff";
  calls = [];
  answer = { data: empty({ id: ME, name: "Me", role: "support_staff" }), error: null };
  tasksAnswer = { data: { open: [], done: [], team: {} }, error: null };
});

describe("GET /api/my-work", () => {
  it("reads the signed-in person's own day", async () => {
    const res = await open();
    expect(res.status).toBe(200);
    expect((await res.json()).alerts_on).toEqual([ME]);
    expect(calls).toEqual([
      { name: "admin_my_work", args: { _admin: ME } },
      { name: "admin_staff_tasks", args: { _person: ME } },
    ]);
  });

  it("refuses support staff who name someone else, without asking the database", async () => {
    const res = await open(`?person=${NOOR}`);
    expect(res.status).toBe(403);
    expect(calls).toEqual([]);
  });

  it("lets a super admin open anyone's day", async () => {
    role = "super_admin";
    answer = { data: empty({ id: NOOR, name: "Noor", role: "support_staff" }), error: null };
    const res = await open(`?person=${NOOR}`);
    expect(res.status).toBe(200);
    expect(calls[0]?.args).toEqual({ _admin: NOOR });
    expect(calls[1]?.args).toEqual({ _person: NOOR });
  });

  it("answers 404 for a name that is not a staff id or not staff", async () => {
    role = "super_admin";
    expect((await open("?person=noor")).status).toBe(404);
    answer = { data: empty(null), error: null };
    expect((await open(`?person=${NOOR}`)).status).toBe(404);
  });

  it("answers 500, never an empty day, when the read fails or the answer is not the expected shape", async () => {
    answer = { data: null, error: { message: "timeout" } };
    expect((await open()).status).toBe(500);
    answer = { data: { calls: 3 }, error: null };
    expect((await open()).status).toBe(500);
    answer = { data: empty({ id: ME, name: "Me", role: "support_staff" }), error: null };
    tasksAnswer = { data: null, error: { message: "timeout" } };
    expect((await open()).status).toBe(500);
  });
});
