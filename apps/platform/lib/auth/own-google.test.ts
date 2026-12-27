import { describe, expect, it } from "vitest";
import { googleEmailOf } from "./own-google";

type Account = Parameters<typeof googleEmailOf>[0];
const identity = (provider: string, identity_data?: Record<string, unknown>) =>
    ({ id: "i", user_id: "u", identity_id: "ii", provider, identity_data }) satisfies NonNullable<Account["identities"]>[number];

describe("googleEmailOf", () => {
    it("knows the account's own Google address, whatever the letters' size", () => {
        const google = identity("google", { email: "Owner@Example.com", email_verified: true });
        expect(googleEmailOf({ email: "owner@Example.com", identities: [identity("email", {}), google] })).toBe("owner@example.com");
    });

    it.each([
        ["no Google account", [identity("email", { email: "owner@example.com", email_verified: true })]],
        ["a Google account with another address", [identity("google", { email: "other@example.com", email_verified: true })]],
        ["an address Google has not verified", [identity("google", { email: "owner@example.com", email_verified: false })]],
        ["an address that only looks verified", [identity("google", { email: "owner@example.com", email_verified: "true" })]],
        ["a Google account that says nothing", [identity("google")]],
        ["no accounts at all", undefined],
    ])("answers null for %s", (_what, identities) => {
        expect(googleEmailOf({ email: "owner@example.com", identities })).toBeNull();
    });

    it("answers null for an account without an email", () => {
        expect(googleEmailOf({ email: undefined, identities: [identity("google", { email: "", email_verified: true })] })).toBeNull();
    });
});
