import { afterEach, describe, expect, it, vi } from "vitest";

const getUserIdentities = vi.fn();
const unlinkIdentity = vi.fn();
vi.mock("@/lib/supabase", () => ({
    supabase: { auth: { getUserIdentities: () => getUserIdentities(), unlinkIdentity: (identity: unknown) => unlinkIdentity(identity) } },
}));

import { loadOtherSignIns, removeSignIn } from "./sign-in-identities";

function identity(provider: string, identityData: Record<string, unknown>, id = `${provider}-1`) {
    return { id, identity_id: id, user_id: "u1", provider, identity_data: identityData, created_at: "2026-11-28T10:00:00Z" };
}

afterEach(() => {
    getUserIdentities.mockReset();
    unlinkIdentity.mockReset();
});

describe("loadOtherSignIns", () => {
    it("lists every way in but the email, with whose account it is", async () => {
        const google = identity("google", { email: "someone@gmail.com", sub: "1" });
        const phone = identity("phone", { phone: "9647701234567" });
        getUserIdentities.mockResolvedValue({ data: { identities: [identity("email", { email: "owner@shop.iq" }), google, phone] }, error: null });
        expect(await loadOtherSignIns()).toEqual([
            { identity: google, provider: "google", account: "someone@gmail.com", addedAt: "2026-11-28T10:00:00Z", removable: true },
            { identity: phone, provider: "phone", account: "9647701234567", addedAt: "2026-11-28T10:00:00Z", removable: true },
        ]);
    });

    it("marks an account's only way in as one that cannot go", async () => {
        getUserIdentities.mockResolvedValue({ data: { identities: [identity("google", { email: "owner@gmail.com" })] }, error: null });
        expect((await loadOtherSignIns())[0]?.removable).toBe(false);
    });

    it("lists nothing for an email-only account", async () => {
        getUserIdentities.mockResolvedValue({ data: { identities: [identity("email", { email: "owner@shop.iq" })] }, error: null });
        expect(await loadOtherSignIns()).toEqual([]);
    });

    it("throws when the auth server cannot say", async () => {
        getUserIdentities.mockResolvedValue({ data: null, error: { message: "network" } });
        await expect(loadOtherSignIns()).rejects.toThrow("sign-in methods unavailable: network");
    });
});

describe("removeSignIn", () => {
    it("unlinks the identity with Supabase and passes on a refusal", async () => {
        const google = identity("google", { email: "someone@gmail.com" });
        unlinkIdentity.mockResolvedValueOnce({ data: {}, error: null });
        expect(await removeSignIn(google)).toEqual({ ok: true });
        expect(unlinkIdentity).toHaveBeenCalledWith(google);
        unlinkIdentity.mockResolvedValueOnce({ data: null, error: { message: "single_identity_not_deletable" } });
        expect(await removeSignIn(google)).toEqual({ ok: false, message: "single_identity_not_deletable" });
    });
});
