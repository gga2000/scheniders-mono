import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/*
 * Adding a person who already has a login, with a new password. The reset's
 * answer was ignored: a refused password still granted access, the screen
 * said it worked, and the staff log recorded "password_reset: true".
 *
 * Round 5: a login that was not staff yet got console access with its old
 * password, so whoever had set that password (a store, say) could sign in.
 */

const logged: Array<{ action: string; details: unknown }> = [];
vi.mock("@/lib/api-auth", () => ({
  requireAdminPermission: async () => ({ user: { id: "me", email: "me@b.co" }, role: "super_admin" }),
  requireAdminFromRequest: async () => ({ user: { id: "me", email: "me@b.co" }, role: "super_admin" }),
}));
vi.mock("@/lib/activity-logger", () => ({
  logAdminAction: async (_admin: unknown, action: string, opts: { details: unknown }) => {
    logged.push({ action, details: opts.details });
  },
}));

let resetError: { message: string; status?: number } | null;
let upserts: string[];
let resets: string[];
/** The login's admin_users row: present for staff, null for a login that is not staff yet. */
let staffRow: { user_id: string; is_active?: boolean } | null;
/** The email's user_profiles row; null for a login whose profile was never saved. */
let profileRow: { id: string; display_name: string } | null;
let profileLookupError: { message: string } | null;
let listUsersError: { message: string } | null;
let created: string[];
/** A failed read of the admin_users row. */
let staffReadError: { message: string } | null;
/** admin_users rows deleted. Remove access never deletes: it switches the row off. */
let deleted: number;
/** admin_users updates (Remove access). */
let switchedOff: unknown[];
/** What happened, in order: "sweep" and "allow" (an auth_password_writes row), "reset", "withdraw". */
let steps: string[];
let allowError: { message: string } | null;
let withdrawError: { message: string } | null;
/** What updateUserById does instead of answering, when set. */
let resetThrows: Error | null;
/** Every updateUserById call's attributes, in order. */
let updates: Array<{ password?: string; app_metadata?: Record<string, unknown> }>;
let clearKeyError: { message: string } | null;
let clearSignInsError: { message: string } | null;
const captureException = vi.fn();
vi.mock("@sentry/nextjs", () => ({ captureException: (...args: unknown[]) => captureException(...args) }));

function from(table: string) {
  const builder = {
    select: () => builder,
    eq: () => builder,
    maybeSingle: async () =>
      table === "user_profiles"
        ? { data: profileLookupError ? null : profileRow, error: profileLookupError }
        : { data: staffReadError ? null : staffRow, error: staffReadError },
    update: (row: unknown) => {
      switchedOff.push(row);
      return { eq: async () => ({ error: null }) };
    },
    upsert: async () => {
      upserts.push(table);
      return { error: null };
    },
    insert: (row: unknown) => {
      if (table === "auth_password_writes") {
        steps.push(`allow ${JSON.stringify(row)}`);
        return {
          select: async () => (allowError ? { data: null, error: allowError } : { data: [{ id: "w1" }], error: null }),
        };
      }
      return Promise.resolve({ error: null });
    },
    delete: () => {
      if (table === "auth_password_writes") {
        return {
          eq: (column: string, value: string) => ({
            // The account's expired rows, cleared before a new one.
            lt: async (bound: string) => {
              steps.push(`sweep ${column}=${value} ${bound}`);
              return { error: null };
            },
            then: (resolve: (answer: { error: { message: string } | null }) => void) => {
              steps.push(`withdraw ${column}=${value}`);
              resolve({ error: withdrawError });
            },
          }),
        };
      }
      if (table === "user_passkeys" || table === "admin_push_subscriptions") {
        return {
          eq: async (column: string, value: string) => {
            steps.push(`delete ${table} ${column}=${value}`);
            return { error: clearSignInsError };
          },
        };
      }
      deleted += 1;
      return { eq: async () => ({ error: null }) };
    },
    then: (resolve: (answer: { count: number; error: null }) => void) => resolve({ count: 0, error: null }),
  };
  return builder;
}

const client = {
  from,
  rpc: async (name: string, args: unknown) => {
    steps.push(`${name} ${JSON.stringify(args)}`);
    return clearSignInsError ? { data: null, error: clearSignInsError } : { data: { passkeys: 2, identities: 1, sessions: 1 }, error: null };
  },
  auth: {
    admin: {
      updateUserById: async (id: string, attributes: { password?: string; app_metadata?: Record<string, unknown> }) => {
        updates.push(attributes);
        if (attributes.password === undefined) {
          steps.push("clear-key");
          return { data: null, error: clearKeyError };
        }
        resets.push(id);
        steps.push("reset");
        if (resetThrows) throw resetThrows;
        return { data: null, error: resetError };
      },
      listUsers: async () =>
        listUsersError
          ? { data: { users: [] }, error: listUsersError }
          : { data: { users: [{ id: "u1", email: "Noor@b.co" }] }, error: null },
      createUser: async ({ email }: { email: string }) => {
        created.push(email);
        return { data: { user: { id: "new" } }, error: null };
      },
    },
  },
};
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => client }));

const { DELETE, POST } = await import("./route");
const send = (body: unknown) =>
  POST(new NextRequest("http://admin.test/api/admin-users", { method: "POST", body: JSON.stringify(body) }));
const add = (password: string | null = "new-password-1") =>
  send({ email: "noor@b.co", adminRole: "support_staff", password });

beforeEach(() => {
  resetError = null;
  upserts = [];
  resets = [];
  staffRow = { user_id: "u1" };
  profileRow = { id: "u1", display_name: "Noor" };
  profileLookupError = null;
  listUsersError = null;
  created = [];
  staffReadError = null;
  deleted = 0;
  switchedOff = [];
  steps = [];
  allowError = null;
  withdrawError = null;
  resetThrows = null;
  updates = [];
  clearKeyError = null;
  clearSignInsError = null;
  captureException.mockClear();
  logged.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/admin-users with a new password for an existing login", () => {
  it("stops when the password is refused: no access, no log", async () => {
    resetError = { message: "Password is known to be weak", status: 422 };

    const res = await add();

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Could not set the new password: Password is known to be weak");
    expect(upserts).toEqual([]);
    expect(logged).toEqual([]);
  });

  it("grants access and logs the reset when it worked", async () => {
    const res = await add();

    expect(res.status).toBe(200);
    expect(upserts).toEqual(["admin_users"]);
    expect(logged[0]).toMatchObject({ action: "grant_admin_access", details: { password_reset: true } });
  });
});

describe("POST /api/admin-users for a login that is not staff yet", () => {
  beforeEach(() => {
    staffRow = null;
  });

  it("refuses without a new password: nothing proves who knows the old one", async () => {
    const res = await add(null);

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe(
      "This email already has a login. Set a new password for it: the old one stops working and every sign-in on it ends.",
    );
    expect(resets).toEqual([]);
    expect(upserts).toEqual([]);
    expect(logged).toEqual([]);
  });

  it("sets the new password first, which ends every sign-in, then grants access", async () => {
    const res = await add();

    expect(res.status).toBe(200);
    expect(resets).toEqual(["u1"]);
    expect(upserts).toEqual(["admin_users"]);
    expect(logged[0]).toMatchObject({ action: "grant_admin_access", details: { password_reset: true, created_account: false } });
  });

  it("grants nothing when the new password is refused", async () => {
    resetError = { message: "Password is known to be weak", status: 422 };

    expect((await add()).status).toBe(400);
    expect(upserts).toEqual([]);
    expect(logged).toEqual([]);
  });
});

describe("POST /api/admin-users and the database's permission for a new password (20261129224752)", () => {
  beforeEach(() => {
    staffRow = null;
  });

  const ALLOWED = ["sweep user_id=u1 expires_at", 'allow {"user_id":"u1","session_id":null}', "reset", "withdraw id=w1"];
  const PROMOTED = [...ALLOWED, "clear-key", 'admin_clear_other_sign_ins {"p_user_id":"u1"}'];

  it("writes the permission for that login, with no session, right before the reset, and withdraws it after", async () => {
    expect((await add()).status).toBe(200);
    expect(steps).toEqual(PROMOTED);
    expect(captureException).not.toHaveBeenCalled();
  });

  it("names the permission in the reset's app_metadata, so only this admin call can spend it, then takes the key off", async () => {
    expect((await add()).status).toBe(200);
    expect(updates).toEqual([
      { password: "new-password-1", app_metadata: { fermi_password_write: "w1" } },
      { app_metadata: { fermi_password_write: null } },
    ]);
  });

  it("reports a key it could not take off, and still grants access (the key names a spent row)", async () => {
    clearKeyError = { message: "timeout" };
    expect((await add()).status).toBe(200);
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException.mock.calls[0]?.[1]).toMatchObject({ tags: { area: "auth", operation: "password-write-key-clear" } });
    expect(upserts).toEqual(["admin_users"]);
  });

  it("withdraws it when the reset is refused", async () => {
    resetError = { message: "Password is known to be weak", status: 422 };
    expect((await add()).status).toBe(400);
    expect(steps).toEqual(ALLOWED);
    expect(captureException).not.toHaveBeenCalled();
  });

  it("withdraws it when the call to the auth server breaks, and grants nothing", async () => {
    resetThrows = new Error("socket hang up");
    expect((await add()).status).toBe(500);
    expect(steps).toEqual(ALLOWED);
    expect(upserts).toEqual([]);
    expect(logged).toEqual([]);
  });

  it("reports a reset the database refused under its own tag, and grants nothing", async () => {
    // What the trigger's 42501 becomes on the way through the auth server.
    resetError = { message: "Database error updating user", status: 500 };
    expect((await add()).status).toBe(500);
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException.mock.calls[0]?.[1]).toMatchObject({
      tags: { area: "auth", operation: "password-write-refused", writer: "staff-password-reset" },
      contexts: { password_write: { status: 500 } },
    });
    expect(upserts).toEqual([]);
  });

  it("reports a permission it could not withdraw, the way the platform does", async () => {
    withdrawError = { message: "db down" };
    expect((await add()).status).toBe(200);
    expect(steps).toEqual(PROMOTED);
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException.mock.calls[0]?.[1]).toMatchObject({ tags: { area: "auth", operation: "password-write-withdraw" } });
    expect(console.error).not.toHaveBeenCalled();
  });

  it("resets nothing and grants nothing when the permission cannot be written", async () => {
    allowError = { message: "db down" };
    const res = await add();
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("Could not set the new password: db down");
    expect(resets).toEqual([]);
    expect(upserts).toEqual([]);
    expect(logged).toEqual([]);
  });
});

describe("POST /api/admin-users promoting a store login to staff", () => {
  beforeEach(() => {
    staffRow = null;
  });

  it("removes its passkeys and every sign-in but its email after the new password, before access is granted", async () => {
    expect((await add()).status).toBe(200);
    const cleared = steps.indexOf('admin_clear_other_sign_ins {"p_user_id":"u1"}');
    expect(cleared).toBeGreaterThan(steps.indexOf("reset"));
    expect(upserts).toEqual(["admin_users"]);
  });

  it("grants nothing when they cannot be removed", async () => {
    clearSignInsError = { message: "db down" };
    const res = await add();
    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain("could not be removed, so access was not given");
    expect(upserts).toEqual([]);
    expect(logged).toEqual([]);
  });

  it("removes nothing when the new password was refused", async () => {
    resetError = { message: "Password is known to be weak", status: 422 };
    expect((await add()).status).toBe(400);
    expect(steps.some((step) => step.startsWith("admin_clear_other_sign_ins"))).toBe(false);
  });

  it("keeps a staff member's Google login when only their password is reset, but not their passkeys and alert devices", async () => {
    staffRow = { user_id: "u1" };
    expect((await add()).status).toBe(200);
    expect(steps.some((step) => step.startsWith("admin_clear_other_sign_ins"))).toBe(false);
    for (const gone of ["delete user_passkeys user_id=u1", "delete admin_push_subscriptions admin_user_id=u1"]) {
      expect(steps.indexOf(gone)).toBeGreaterThan(steps.indexOf("reset"));
    }
  });

  it("says so when a staff member's old passkeys could not be removed", async () => {
    staffRow = { user_id: "u1" };
    clearSignInsError = { message: "db down" };
    const res = await add();
    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain("The new password is set, but the old passkeys");
    expect(logged).toEqual([]);
  });
});

describe("POST /api/admin-users for a staff member's role change", () => {
  it("needs no password and leaves theirs alone", async () => {
    const res = await add(null);

    expect(res.status).toBe(200);
    expect(resets).toEqual([]);
    expect(upserts).toEqual(["admin_users"]);
    expect(logged[0]).toMatchObject({ details: { password_reset: false } });
  });
});

describe("POST /api/admin-users when the login has no profile row", () => {
  beforeEach(() => {
    profileRow = null;
  });

  it("writes the profile before granting access, so the person's Team page and name work", async () => {
    // The first try created the login but could not save the profile; staff added the person again.
    staffRow = null;
    const res = await add();

    expect(res.status).toBe(200);
    expect(created).toEqual([]);
    expect(resets).toEqual(["u1"]);
    expect(upserts).toEqual(["user_profiles", "admin_users"]);
  });

  it("stops, and creates no second login, when the login list cannot be read", async () => {
    listUsersError = { message: "auth down" };

    expect((await add()).status).toBe(500);
    expect(created).toEqual([]);
    expect(upserts).toEqual([]);
    expect(logged).toEqual([]);
  });
});

describe("POST /api/admin-users when a read fails or the form is wrong", () => {
  it("stops when the profile lookup fails, instead of treating the email as new", async () => {
    profileLookupError = { message: "timeout" };

    expect((await add()).status).toBe(500);
    expect(resets).toEqual([]);
    expect(created).toEqual([]);
    expect(upserts).toEqual([]);
  });

  it.each([
    ["no email", { adminRole: "support_staff" }, "A valid email is required"],
    ["a role that does not exist", { email: "noor@b.co", adminRole: "owner" }, "adminRole must be 'super_admin' or 'support_staff'"],
    ["a short password", { email: "noor@b.co", adminRole: "support_staff", password: "short" }, "Password must be at least 8 characters"],
    ["no body", null, "A valid email is required"],
  ])("refuses %s with a plain reason", async (_name, body, error) => {
    const res = await send(body);

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe(error);
    expect(upserts).toEqual([]);
  });
});

// Round 11: a failed read of the admin row answered 404 "Not an admin user".
describe("DELETE /api/admin-users", () => {
  const STAFF_ID = "11111111-1111-4111-8111-111111111111";
  const remove = (userId = STAFF_ID) =>
    DELETE(new NextRequest(`http://admin.test/api/admin-users?userId=${encodeURIComponent(userId)}`, { method: "DELETE" }));

  it("switches a staff member's login off, keeps their row and history, and logs it", async () => {
    const res = await remove();

    expect(res.status).toBe(200);
    expect(switchedOff).toEqual([{ is_active: false }]);
    expect(deleted).toBe(0);
    expect(logged.map((entry) => entry.action)).toEqual(["remove_admin_access"]);
  });

  it("does nothing more, and logs nothing, for a login already switched off", async () => {
    staffRow = { user_id: STAFF_ID, is_active: false };

    const res = await remove();

    expect(res.status).toBe(200);
    expect(switchedOff).toEqual([]);
    expect(logged).toEqual([]);
  });

  // Round 13: an id that is not a uuid reached the database, which refused to
  // compare it, and the answer was a 500 "Could not read this admin".
  it("answers 404 for an id that is not a login id, without asking the database", async () => {
    staffReadError = { message: 'invalid input syntax for type uuid: "u1"' };

    for (const id of ["u1", "1", "not-a-uuid", `${STAFF_ID}x`]) {
      const res = await remove(id);
      expect(res.status, id).toBe(404);
      expect((await res.json()).error).toBe("Not an admin user");
    }
    expect(deleted).toBe(0);
  });

  it("says the read failed, and removes nothing, when the admin row cannot be read", async () => {
    staffReadError = { message: "timeout" };

    const res = await remove();

    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("Could not read this admin. Try again.");
    expect(deleted).toBe(0);
    expect(switchedOff).toEqual([]);
    expect(logged).toEqual([]);
  });

  it("answers 404 for a person who is not staff", async () => {
    staffRow = null;

    expect((await remove()).status).toBe(404);
    expect(deleted).toBe(0);
  });
});
