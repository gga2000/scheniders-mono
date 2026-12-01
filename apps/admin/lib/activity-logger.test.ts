import { describe, it, expect, vi, beforeEach } from "vitest";

// Captures what the logger hands to PostgREST so the assertions below are about
// the actual column names, not about the helper's own types.
const inserted: unknown[] = [];
const insert = vi.fn((rows: unknown) => {
  inserted.push(rows);
  return Promise.resolve({ error: null });
});
/** The rows already on record for a log-once lookup, and the filters each lookup used. */
let onRecord: { id: string }[] = [];
const lookups: Record<string, unknown>[] = [];
function lookup() {
  const filters: Record<string, unknown> = {};
  const chain = {
    eq: (column: string, value: unknown) => {
      filters[column] = value;
      return chain;
    },
    in: (column: string, value: unknown) => {
      filters[column] = value;
      return chain;
    },
    gte: () => chain,
    limit: () => {
      lookups.push(filters);
      return Promise.resolve({ data: onRecord, error: null });
    },
  };
  return chain;
}
const from = vi.fn(() => ({ insert, select: () => lookup() }));

vi.mock("./admin-supabase", () => ({
  createAdminClient: () => ({ from }),
}));

const captureException = vi.fn();
vi.mock("@sentry/nextjs", () => ({ captureException }));

const { logAdminAction, logAdminActionOnce, logAdminActivity, logAdminActivityBatch } = await import("./activity-logger");

const UUID = "11111111-2222-3333-4444-555555555555";

/** The live `admin_activity_logs` columns. An insert naming anything else is
 *  rejected by PostgREST, which is how admin logging silently recorded nothing
 *  for ~178 days: three call sites wrote `admin_id`, which does not exist. */
const COLUMNS = [
  "admin_user_id",
  "admin_label",
  "actor_email",
  "tenant_id",
  "action",
  "details",
  "ip_address",
  "user_agent",
];

beforeEach(() => {
  inserted.length = 0;
  onRecord = [];
  lookups.length = 0;
  insert.mockClear();
  from.mockClear();
  captureException.mockClear();
});

describe("logAdminActivity", () => {
  it("writes to admin_activity_logs", async () => {
    await logAdminActivity({ adminUserId: UUID, action: "impersonate" });
    expect(from).toHaveBeenCalledWith("admin_activity_logs");
  });

  it("emits only real columns — never admin_id", async () => {
    await logAdminActivity({ adminUserId: UUID, action: "impersonate" });
    const row = inserted[0] as Record<string, unknown>;

    expect(Object.keys(row).sort()).toEqual([...COLUMNS].sort());
    expect(row).not.toHaveProperty("admin_id");
  });

  it("puts a uuid actor in admin_user_id", async () => {
    await logAdminActivity({
      adminUserId: UUID,
      actorEmail: "admin@example.com",
      tenantId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
      action: "impersonate",
    });
    const row = inserted[0] as Record<string, unknown>;

    expect(row.admin_user_id).toBe(UUID);
    expect(row.actor_email).toBe("admin@example.com");
    expect(row.tenant_id).toBe("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");
    expect(row.action).toBe("impersonate");
  });

  it("routes a non-uuid actor to admin_label, leaving admin_user_id null", async () => {
    // `admin_user_id` is a uuid column; "system" would abort the insert.
    await logAdminActivity({ adminUserId: "system", action: "bulk_suspend" });
    const row = inserted[0] as Record<string, unknown>;

    expect(row.admin_user_id).toBeNull();
    expect(row.admin_label).toBe("system");
  });

  it("does not label a real admin actor as 'system'", async () => {
    // The Activity page shows admin_label before actor_email, so a "system"
    // fallback here would hide the admin who paused/unpaused/impersonated.
    await logAdminActivity({
      adminUserId: UUID,
      actorEmail: "admin@example.com",
      action: "pause_tenant",
    });
    const row = inserted[0] as Record<string, unknown>;

    expect(row.admin_label).toBeNull();
    expect(row.actor_email).toBe("admin@example.com");
  });

  it("keeps an explicit adminLabel", async () => {
    await logAdminActivity({ adminUserId: UUID, adminLabel: "Ali", action: "pause_tenant" });
    expect((inserted[0] as Record<string, unknown>).admin_label).toBe("Ali");
  });

  it("defaults details to an object and the nullable columns to null", async () => {
    await logAdminActivity({ adminUserId: null, action: "noop" });
    const row = inserted[0] as Record<string, unknown>;

    expect(row.details).toEqual({});
    expect(row.tenant_id).toBeNull();
    expect(row.ip_address).toBeNull();
    expect(row.user_agent).toBeNull();
    expect(row.admin_label).toBe("system");
  });
});

describe("logAdminActivityBatch", () => {
  it("writes one row per tenant in a single insert, sharing the envelope", async () => {
    await logAdminActivityBatch({
      adminUserId: UUID,
      actorEmail: "admin@example.com",
      tenantIds: ["t-1", "t-2", "t-3"],
      action: "bulk_suspend",
      details: { reason: "nonpayment" },
    });

    expect(insert).toHaveBeenCalledTimes(1);
    const rows = inserted[0] as Record<string, unknown>[];
    expect(rows).toHaveLength(3);
    expect(rows.map((r) => r.tenant_id)).toEqual(["t-1", "t-2", "t-3"]);

    for (const row of rows) {
      expect(Object.keys(row).sort()).toEqual([...COLUMNS].sort());
      expect(row).not.toHaveProperty("admin_id");
      expect(row.admin_user_id).toBe(UUID);
      expect(row.action).toBe("bulk_suspend");
      expect(row.details).toEqual({ reason: "nonpayment" });
    }
  });

  it("does not touch the database for an empty tenant list", async () => {
    await logAdminActivityBatch({ adminUserId: UUID, tenantIds: [], action: "bulk_suspend" });
    expect(from).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });
});

describe("logAdminAction", () => {
  it("logs under the admin who made the request", async () => {
    await logAdminAction({ user: { id: UUID, email: "boss@example.com" } }, "update_tags", {
      tenantId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
      details: { tags: ["vip"] },
    });
    expect(inserted[0]).toMatchObject({
      admin_user_id: UUID,
      actor_email: "boss@example.com",
      admin_label: null,
      tenant_id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
      action: "update_tags",
      details: { tags: ["vip"] },
    });
  });
});

describe("logAdminActionOnce", () => {
  const RECEIPT = "44444444-4444-4444-8444-444444444444";
  const PRESS = "99999999-9999-4999-8999-999999999999";
  const admin = { user: { id: UUID, email: "noor@fermi.iq" } };

  it("logs a first send with its id, under press_id when request_id already names the receipt", async () => {
    await logAdminActionOnce(admin, "claim_topup_request", { requestId: PRESS, repeat: false, idKey: "press_id" }, {
      details: { request_id: RECEIPT },
    });
    expect(lookups).toEqual([]);
    expect(inserted[0]).toMatchObject({ action: "claim_topup_request", details: { request_id: RECEIPT, press_id: PRESS } });
  });

  it("on a repeat, writes the row the first send lost, and only that once", async () => {
    await logAdminActionOnce(
      admin,
      "claim_topup_request",
      { requestId: PRESS, repeat: true, idKey: "press_id", sameSend: ["take_over_topup_request"] },
      { details: { request_id: RECEIPT } },
    );
    expect(lookups).toEqual([
      { admin_user_id: UUID, action: ["claim_topup_request", "take_over_topup_request"], "details->>press_id": PRESS },
    ]);
    expect(inserted).toHaveLength(1);
    onRecord = [{ id: "row-1" }];
    await logAdminActionOnce(admin, "claim_topup_request", { requestId: PRESS, repeat: true, idKey: "press_id" }, {
      details: { request_id: RECEIPT },
    });
    expect(inserted).toHaveLength(1);
  });

  it("keeps the id under request_id by default", async () => {
    await logAdminActionOnce(admin, "money_reminder", { requestId: PRESS, repeat: true }, { details: { reason: "debt" } });
    expect(lookups[0]).toMatchObject({ "details->>request_id": PRESS, action: ["money_reminder"] });
    expect(inserted[0]).toMatchObject({ details: { reason: "debt", request_id: PRESS } });
  });
});

describe("a log row that is not written", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("is reported when the database refuses it, and does not fail the action", async () => {
    insert.mockImplementationOnce(() => Promise.resolve({ error: { message: "permission denied" } }) as never);
    await expect(logAdminAction({ user: { id: UUID } }, "approve_topup_request")).resolves.toBeUndefined();
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(String(captureException.mock.calls[0][0])).toContain('"approve_topup_request"');
  });

  it("is reported when the request itself fails, and does not fail the action", async () => {
    insert.mockImplementationOnce(() => Promise.reject(new Error("fetch failed")));
    await expect(
      logAdminActivityBatch({ adminUserId: UUID, action: "bulk_action", tenantIds: ["aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"] }),
    ).resolves.toBeUndefined();
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(String(captureException.mock.calls[0][0])).toContain("fetch failed");
  });

  it("reports nothing when the row is written", async () => {
    await logAdminAction({ user: { id: UUID } }, "update_tags");
    expect(captureException).not.toHaveBeenCalled();
  });
});
