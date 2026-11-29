// @vitest-environment node
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { leakedPasswordFix, passwordIsLeaked, rangeHasSuffix } from "./leaked-password";

const sha1 = (text: string) => createHash("sha1").update(text).digest("hex").toUpperCase();

describe("rangeHasSuffix", () => {
    it("finds a listed suffix and skips padding lines (count 0)", () => {
        const range = "AAA111:3\r\nBBB222:0\r\nCCC333:12";
        expect(rangeHasSuffix(range, "AAA111")).toBe(true);
        expect(rangeHasSuffix(range, "CCC333")).toBe(true);
        expect(rangeHasSuffix(range, "BBB222")).toBe(false);
        expect(rangeHasSuffix(range, "DDD444")).toBe(false);
    });
});

describe("passwordIsLeaked", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("sends only the first 5 characters of the SHA-1, padded, and matches the rest here", async () => {
        const hash = sha1("ahmead11");
        const fetchMock = vi.fn(async () => new Response(`0000000000000000000000000000000000A:0\r\n${hash.slice(5)}:42`));
        vi.stubGlobal("fetch", fetchMock);

        expect(await passwordIsLeaked("ahmead11")).toBe(true);
        expect(fetchMock).toHaveBeenCalledWith(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
            headers: { "Add-Padding": "true" },
            signal: undefined,
        });
        expect(JSON.stringify(fetchMock.mock.calls)).not.toContain("ahmead11");
    });

    it("says no for a password not in the range", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => new Response("0000000000000000000000000000000000A:5")));
        expect(await passwordIsLeaked("ahmead11lmi")).toBe(false);
    });

    it("does not know when the list cannot be reached (Supabase still checks)", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
        expect(await passwordIsLeaked("ahmead11")).toBeNull();
        vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
        expect(await passwordIsLeaked("ahmead11")).toBeNull();
    });
});

describe("leakedPasswordFix", () => {
    it("puts the shop's address on the end", () => {
        expect(leakedPasswordFix("ahmead11", "lmi", 72)).toBe("ahmead11lmi");
        expect(leakedPasswordFix("ahmead11", " LMI ", 72)).toBe("ahmead11lmi");
    });

    it("offers nothing without an address, when it is already there, or past the limit", () => {
        expect(leakedPasswordFix("ahmead11", "", 72)).toBeNull();
        expect(leakedPasswordFix("ahmead11lmi", "lmi", 72)).toBeNull();
        expect(leakedPasswordFix("a".repeat(70), "lmi", 72)).toBeNull();
    });
});
