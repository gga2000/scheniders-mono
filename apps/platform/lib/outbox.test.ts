// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OutboxChange } from "./outbox";

/*
 * Each "page" is a fresh copy of the module (its own page id), all on one
 * storage and one lock table, as tabs of one browser are.
 */

const held = new Map<string, () => void>();
const locks = {
    request: (name: string, run: () => Promise<void>) => {
        held.set(name, () => undefined);
        return run().then(() => { held.delete(name); });
    },
    query: async () => ({ held: [...held.keys()].map((name) => ({ name })), pending: [] }),
};
const OWNER = { tenantId: "t1", userId: "u1" };
const STATUS: OutboxChange = { kind: "orderStatus", orderId: "o1", status: "contacted", expectedVersion: 1 };

async function openPage(owner: typeof OWNER | null = OWNER) {
    vi.resetModules();
    const page = await import("./outbox");
    page.setOutboxOwner(owner);
    return page;
}

beforeEach(() => {
    held.clear();
    window.localStorage.clear();
    Object.defineProperty(navigator, "locks", { value: locks, configurable: true });
});
afterEach(() => { vi.restoreAllMocks(); });

describe("changes kept on the device", () => {
    it("leaves a change to the page that sends it, and hands it on once that page is gone", async () => {
        const first = await openPage();
        first.keepChange(STATUS, "426");
        const second = await openPage();
        expect(await second.leftChanges(OWNER)).toEqual([]);

        held.clear(); // the first page is closed
        const left = await second.leftChanges(OWNER);
        expect(left).toMatchObject([{ label: "426", change: STATUS }]);
        left[0].forget();
        expect(await second.leftChanges(OWNER)).toEqual([]);
    });

    it("forgets a change that was answered and lets the page lock go", async () => {
        const page = await openPage();
        const one = page.keepChange(STATUS, "1");
        const two = page.keepChange({ ...STATUS, orderId: "o2" }, "2");
        one();
        await Promise.resolve();
        expect(held.size).toBe(1);
        two();
        await vi.waitFor(() => expect(held.size).toBe(0));
        expect(window.localStorage.length).toBe(0);
    });

    it("never hands one person's or shop's change to another", async () => {
        (await openPage()).keepChange(STATUS, "426");
        held.clear();
        const next = await openPage({ tenantId: "t1", userId: "u2" });
        expect(await next.leftChanges({ tenantId: "t1", userId: "u2" })).toEqual([]);
        expect(await next.leftChanges({ tenantId: "t2", userId: "u1" })).toEqual([]);
        expect(await next.leftChanges(OWNER)).toHaveLength(1);
    });

    it("keeps nothing when nobody may write, the browser has no locks or storage is full", async () => {
        (await openPage(null)).keepChange(STATUS, "1");
        const page = await openPage();
        vi.spyOn(console, "warn").mockImplementation(() => undefined);
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
        expect(() => page.keepChange(STATUS, "1")()).not.toThrow();
        vi.restoreAllMocks();
        Reflect.deleteProperty(navigator, "locks");
        page.keepChange(STATUS, "1");
        expect(window.localStorage.length).toBe(0);
        expect(await page.leftChanges(OWNER)).toEqual([]);
    });

    it("drops what it cannot read", async () => {
        window.localStorage.setItem("outbox:t1:u1:x", "{");
        expect(await (await openPage()).leftChanges(OWNER)).toEqual([]);
        expect(window.localStorage.length).toBe(0);
    });
});
