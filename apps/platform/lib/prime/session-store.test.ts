import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { primeAccountKey, primeSessionStore } from "./session-store";

const config = { baseUrl: "https://prime.test/myp/webapi", systemCode: "SYS", password: "pw", initialToken: "init" };

function stubDb(row: unknown, errors: { read?: string; save?: string } = {}) {
    const eq = vi.fn(() => ({ maybeSingle: async () => ({ data: row, error: errors.read ? { message: errors.read } : null }) }));
    const from = vi.fn(() => ({ select: () => ({ eq }) }));
    const rpc = vi.fn(async () => ({ data: null, error: errors.save ? { message: errors.save } : null }));
    return { db: { from, rpc } as unknown as SupabaseClient, from, eq, rpc };
}

describe("primeAccountKey", () => {
    it("is a hash of host and system code, so the code itself is never stored", () => {
        const key = primeAccountKey(config);
        expect(key).toMatch(/^[0-9a-f]{64}$/);
        expect(key).not.toContain("SYS");
        expect(primeAccountKey({ ...config, systemCode: "OTHER" })).not.toBe(key);
    });
});

describe("primeSessionStore", () => {
    it("reads this account's saved token, or null when none is saved", async () => {
        const saved = stubDb({ access_token: "x".repeat(40) });
        expect(await primeSessionStore(config, saved.db).read()).toBe("x".repeat(40));
        expect(saved.from).toHaveBeenCalledWith("prime_system_session");
        expect(saved.eq).toHaveBeenCalledWith("account_key", primeAccountKey(config));

        expect(await primeSessionStore(config, stubDb(null).db).read()).toBeNull();
    });

    it("saves through the function that keeps the later token", async () => {
        const { db, rpc } = stubDb(null);
        await primeSessionStore(config, db).save("t".repeat(40), new Date("2027-01-10T00:00:00Z"));
        expect(rpc).toHaveBeenCalledWith("save_prime_system_session", {
            _account_key: primeAccountKey(config),
            _access_token: "t".repeat(40),
            _expires_at: "2027-01-10T00:00:00.000Z",
        });
    });

    it("fails loudly when the database refuses", async () => {
        await expect(primeSessionStore(config, stubDb(null, { read: "down" }).db).read()).rejects.toThrow("Prime session read failed: down");
        await expect(primeSessionStore(config, stubDb(null, { save: "down" }).db).save("t".repeat(40), new Date())).rejects.toThrow(
            "Prime session save failed: down",
        );
    });
});
