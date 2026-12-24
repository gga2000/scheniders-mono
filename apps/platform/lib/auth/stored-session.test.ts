import { stringToBase64URL } from "@supabase/ssr";
import { describe, expect, it } from "vitest";
import { readStoredUser } from "./stored-session";

const value = "base64-" + stringToBase64URL(JSON.stringify({ access_token: "a", user: { id: "u-1", email: "علي" } }));

describe("readStoredUser", () => {
    it("reads the signed-in user from a whole or a split cookie", () => {
        expect(readStoredUser(`x=1; sb-abc-auth-token=${value}`)).toMatchObject({ id: "u-1", email: "علي" });
        const half = Math.ceil(value.length / 2);
        const split = `sb-abc-auth-token.1=${value.slice(half)}; sb-abc-auth-token.0=${value.slice(0, half)}`;
        expect(readStoredUser(split)).toMatchObject({ id: "u-1" });
    });

    it("is null when signed out, half written or only mid sign-in", () => {
        expect(readStoredUser("")).toBeNull();
        expect(readStoredUser("sb-abc-auth-token=base64-eyJ")).toBeNull();
        expect(readStoredUser("sb-abc-auth-token-code-verifier=xyz")).toBeNull();
        expect(readStoredUser(`sb-abc-auth-token=${encodeURIComponent(JSON.stringify({ user: null }))}`)).toBeNull();
    });
});
