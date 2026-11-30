// @vitest-environment node
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cryptoRandomBelow, passwordIsLeaked, rangeHasSuffix, strongPasswordSuggestion } from "./leaked-password";
import { PASSWORD_MAX_LENGTH, passwordIsWeak, passwordStrength } from "./password-policy";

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

describe("strongPasswordSuggestion", () => {
    afterEach(() => vi.restoreAllMocks());

    it("is four groups of four unmistakable letters and digits, strong on the meter", () => {
        for (let i = 0; i < 50; i++) {
            const suggestion = strongPasswordSuggestion();
            expect(suggestion).toMatch(/^[a-km-np-zA-HJ-NP-Z2-9]{4}(-[a-km-np-zA-HJ-NP-Z2-9]{4}){3}$/);
            expect(suggestion).toMatch(/[a-z]/);
            expect(suggestion).toMatch(/[A-Z]/);
            expect(suggestion).toMatch(/\d/);
            expect(suggestion.length).toBeLessThanOrEqual(PASSWORD_MAX_LENGTH);
            expect(passwordStrength(suggestion)).toBe(5);
            expect(passwordIsWeak(suggestion)).toBe(false);
        }
    });

    it("comes from the cryptographic random source, so no two visits get the same one", () => {
        const spy = vi.spyOn(crypto, "getRandomValues");
        const seen = new Set(Array.from({ length: 200 }, () => strongPasswordSuggestion()));
        expect(spy).toHaveBeenCalled();
        expect(seen.size).toBe(200);
    });

    it("draws again until it has both cases and a digit", () => {
        // First draw: all "a" (index 0); then cycle through the alphabet.
        const draws = [...Array.from({ length: 16 }, () => 0), ...Array.from({ length: 16 }, (_, i) => (i * 7) % 54)];
        const suggestion = strongPasswordSuggestion(() => draws.shift() ?? 0);
        expect(suggestion).not.toBe("aaaa-aaaa-aaaa-aaaa");
        expect(suggestion).toMatch(/[a-z]/);
        expect(suggestion).toMatch(/[A-Z]/);
        expect(suggestion).toMatch(/\d/);
    });
});

describe("cryptoRandomBelow", () => {
    afterEach(() => vi.restoreAllMocks());

    it("throws away the values that would favour small results", () => {
        const values = [0xffff_ffff, 12];
        vi.spyOn(crypto, "getRandomValues").mockImplementation(<T extends ArrayBufferView | null>(array: T): T => {
            if (array instanceof Uint32Array) array[0] = values.shift() ?? 0;
            return array;
        });
        // 2^32 is not a multiple of 54, so the top value is refused and 12 is used.
        expect(cryptoRandomBelow(54)).toBe(12);
    });
});
