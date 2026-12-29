import { describe, expect, it, vi } from "vitest";
import { changeSignupEmail, confirmResendWaitSeconds, storeConfigsWithPhone } from "./signup-fix";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

describe("confirmResendWaitSeconds", () => {
    it("reads the pause the auth server asks for", () => {
        expect(
            confirmResendWaitSeconds({
                status: 429,
                code: "over_email_send_rate_limit",
                message: "For security purposes, you can only request this after 37 seconds.",
            }),
        ).toBe(37);
    });

    it("waits a minute when the pause is not said, and at least a second", () => {
        expect(confirmResendWaitSeconds({ status: 429, message: "Email rate limit exceeded" })).toBe(60);
        expect(confirmResendWaitSeconds({ status: 429, message: "you can only request this after 0 seconds." })).toBe(1);
    });

    it("is null for any other refusal", () => {
        expect(confirmResendWaitSeconds({ status: 500, message: "Error sending confirmation email" })).toBeNull();
    });
});

describe("storeConfigsWithPhone", () => {
    it("writes the number where sign-up wrote it, keeping everything else", () => {
        const fixed = storeConfigsWithPhone(
            { template: "general", contact: { whatsapp_number: "07801111111", instagram: null } },
            { theme: "x", commerce: { whatsapp_number: "07801111111", enable_whatsapp_order: true, currency: "IQD" } },
            "07802222222",
        );
        expect(fixed).toEqual({
            store_config: { template: "general", contact: { whatsapp_number: "07802222222", instagram: null } },
            store_config_v2: { theme: "x", commerce: { whatsapp_number: "07802222222", enable_whatsapp_order: true, currency: "IQD" } },
        });
    });

    it("adds the number to a store that signed up without one", () => {
        const fixed = storeConfigsWithPhone({ contact: { whatsapp_number: null } }, { theme: "x" }, "07802222222");
        expect(fixed.store_config).toEqual({ contact: { whatsapp_number: "07802222222" } });
        expect(fixed.store_config_v2).toEqual({ theme: "x", commerce: { whatsapp_number: "07802222222", enable_whatsapp_order: true } });
    });

    it("leaves a config that is not there as it is", () => {
        expect(storeConfigsWithPhone(null, null, "07802222222")).toEqual({ store_config: null, store_config_v2: null });
    });
});

/** A service client that records every write, in order. `runs`: the shops the owner runs. */
function fakeDb(
    options: {
        resendError?: { status?: number; code?: string; message: string } | null;
        failAuthTo?: string;
        confirmedMeanwhile?: boolean;
        runs?: string[];
    } = {},
) {
    const writes: string[] = [];
    const runs = options.runs ?? ["t1"];
    const table = (name: string) => ({
        insert: (row: Record<string, unknown>) => {
            writes.push(`${name}.insert ${JSON.stringify(row)}`);
            return Promise.resolve({ error: null });
        },
        select: () => ({ eq: () => ({ eq: () => ({ eq: () => Promise.resolve({ data: runs.map((tenant_id) => ({ tenant_id })), error: null }) }) }) }),
        update: (row: Record<string, unknown>) => ({
            eq: () => {
                writes.push(`${name}.update ${JSON.stringify(row)}`);
                return Promise.resolve({ error: null });
            },
            in: (_column: string, ids: string[]) => ({
                eq: (column: string, value: string) => {
                    writes.push(`${name}.update ${JSON.stringify(row)} of ${ids.join()} where ${column} is ${value}`);
                    return Promise.resolve({ error: null });
                },
            }),
        }),
        delete: () => ({
            eq: () => ({
                eq: () => {
                    writes.push(`${name}.delete`);
                    return Promise.resolve({ error: null });
                },
            }),
        }),
    });
    const db = {
        from: vi.fn(table),
        auth: {
            admin: {
                getUserById: vi.fn(() =>
                    Promise.resolve({
                        data: { user: { email_confirmed_at: options.confirmedMeanwhile ? "2026-12-24T00:00:00Z" : null } },
                        error: null,
                    }),
                ),
                updateUserById: vi.fn((_id: string, attrs: { email: string }) => {
                    writes.push(`auth.email ${attrs.email}`);
                    return Promise.resolve({
                        data: {},
                        error: options.failAuthTo === attrs.email ? { message: "Database error updating user" } : null,
                    });
                }),
            },
            resend: vi.fn((params: { email: string }) => {
                writes.push(`resend ${params.email}`);
                return Promise.resolve({ data: {}, error: options.resendError ?? null });
            }),
        },
    };
    return { db: db as unknown as ServiceClient, writes };
}

const ACCOUNT = { userId: "u1", from: "shop@gmial.com", to: "shop@gmail.com" };

describe("changeSignupEmail", () => {
    it("moves the account, its profile and its store, then mails the new address", async () => {
        const { db, writes } = fakeDb();
        expect(await changeSignupEmail(db, ACCOUNT, "https://app.test/cb")).toEqual({ ok: true });
        expect(writes).toEqual([
            'auth_contact_writes.insert {"user_id":"u1","kind":"email"}',
            "auth.email shop@gmail.com",
            'user_profiles.update {"email":"shop@gmail.com"}',
            'tenants.update {"contact_email":"shop@gmail.com"} of t1 where contact_email is shop@gmial.com',
            "resend shop@gmail.com",
        ]);
    });

    it("touches no shop when the account runs none", async () => {
        const { db, writes } = fakeDb({ runs: [] });
        expect(await changeSignupEmail(db, ACCOUNT, "https://app.test/cb")).toEqual({ ok: true });
        expect(writes.filter((write) => write.startsWith("tenants"))).toEqual([]);
    });

    it("puts everything back and says how long to wait when the auth server pauses the mail", async () => {
        const { db, writes } = fakeDb({
            resendError: { status: 429, code: "over_email_send_rate_limit", message: "you can only request this after 42 seconds." },
        });
        expect(await changeSignupEmail(db, ACCOUNT, "https://app.test/cb")).toEqual({ ok: false, waitSeconds: 42 });
        expect(writes.slice(5)).toEqual([
            'auth_contact_writes.insert {"user_id":"u1","kind":"email"}',
            "auth.email shop@gmial.com",
            'user_profiles.update {"email":"shop@gmial.com"}',
            'tenants.update {"contact_email":"shop@gmial.com"} of t1 where contact_email is shop@gmail.com',
        ]);
    });

    it("goes back when the old link confirmed the account meanwhile, so nobody holds an address they did not prove", async () => {
        const { db, writes } = fakeDb({ confirmedMeanwhile: true });
        expect(await changeSignupEmail(db, ACCOUNT, "https://app.test/cb")).toEqual({ ok: false, confirmed: true });
        expect(writes.slice(5)).toEqual([
            'auth_contact_writes.insert {"user_id":"u1","kind":"email"}',
            "auth.email shop@gmial.com",
            'user_profiles.update {"email":"shop@gmial.com"}',
            'tenants.update {"contact_email":"shop@gmial.com"} of t1 where contact_email is shop@gmail.com',
        ]);
        expect(db.auth.admin.updateUserById).toHaveBeenCalledWith("u1", { email: ACCOUNT.to, app_metadata: { signup_email_moved: true } });
    });

    it("touches nothing else, and takes the allowance back, when the account cannot move", async () => {
        const { db, writes } = fakeDb({ failAuthTo: "shop@gmail.com" });
        const result = await changeSignupEmail(db, ACCOUNT, "https://app.test/cb");
        expect(result.ok).toBe(false);
        expect(writes).toEqual([
            'auth_contact_writes.insert {"user_id":"u1","kind":"email"}',
            "auth.email shop@gmail.com",
            "auth_contact_writes.delete",
        ]);
    });

    it("throws when the account cannot be put back, so a half move is never quiet", async () => {
        const { db } = fakeDb({ resendError: { status: 500, message: "smtp down" }, failAuthTo: "shop@gmial.com" });
        await expect(changeSignupEmail(db, ACCOUNT, "https://app.test/cb")).rejects.toThrow(/not undone/);
    });
});
