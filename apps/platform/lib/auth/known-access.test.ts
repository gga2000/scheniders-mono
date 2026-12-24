import { beforeEach, describe, expect, it } from "vitest";
import { KNOWN_ACCESS_PREFIX, forgetAccess, recallAccess, rememberAccess } from "./known-access";

const profile = { id: "u-1", email: "a@b.c", display_name: null, role: "employee", avatar_url: null, current_tenant_id: "t-1" };
const access = { profile, tenantId: "t-1", role: "admin" as const, permissions: ["orders.view"] };
const DAY = 24 * 60 * 60 * 1000;

beforeEach(() => localStorage.clear());

describe("known access", () => {
    it("is kept per user for a week, until forgotten", () => {
        rememberAccess("u-1", access, localStorage, 0);
        expect(recallAccess("u-1", localStorage, 6 * DAY)).toEqual({ ...access, at: 0 });
        expect(recallAccess("u-2", localStorage, 0)).toBeNull();
        expect(recallAccess("u-1", localStorage, 8 * DAY)).toBeNull();
        forgetAccess("u-1", localStorage);
        expect(recallAccess("u-1", localStorage, 0)).toBeNull();
    });

    it("refuses a broken value, an unknown role and another user's copy", () => {
        for (const raw of ["{", JSON.stringify({ ...access, at: 0, role: "owner" }), JSON.stringify({ ...access, at: 0, profile: { ...profile, id: "u-9" } })]) {
            localStorage.setItem(KNOWN_ACCESS_PREFIX + "u-1", raw);
            expect(recallAccess("u-1", localStorage, 0)).toBeNull();
        }
    });
});
