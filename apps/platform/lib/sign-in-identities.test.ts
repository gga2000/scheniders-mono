import { afterEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
const unlinkIdentity = vi.fn();
vi.mock("@/lib/supabase", () => ({
    supabase: { auth: { getUser: () => getUser(), unlinkIdentity: (identity: unknown) => unlinkIdentity(identity) } },
}));

import { loadOtherSignIns, removeSignIn } from "./sign-in-identities";

function identity(provider: string, identityData: Record<string, unknown>, id = `${provider}-1`) {
    return { id, identity_id: id, user_id: "u1", provider, identity_data: identityData, created_at: "2026-11-28T10:00:00Z" };
}

/** What the auth server answers for the signed-in account. */
function account(identities: ReturnType<typeof identity>[], email: string | undefined = "owner@shop.iq") {
    getUser.mockResolvedValue({ data: { user: { id: "u1", email, identities } }, error: null });
}

afterEach(() => {
    getUser.mockReset();
    unlinkIdentity.mockReset();
});

describe("loadOtherSignIns", () => {
    it("lists every way in but the email, with whose account it is", async () => {
        const google = identity("google", { email: "someone@gmail.com", sub: "1" });
        const phone = identity("phone", { phone: "9647701234567" });
        account([identity("email", { email: "owner@shop.iq" }), google, phone]);
        expect(await loadOtherSignIns()).toEqual([
            { identity: google, provider: "google", account: "someone@gmail.com", addedAt: "2026-11-28T10:00:00Z", removable: true, usesAccountEmail: false },
            { identity: phone, provider: "phone", account: "9647701234567", addedAt: "2026-11-28T10:00:00Z", removable: true, usesAccountEmail: false },
        ]);
    });

    it("marks an account's only way in as one that cannot go", async () => {
        account([identity("google", { email: "owner@gmail.com" })], "owner@gmail.com");
        expect((await loadOtherSignIns())[0]?.removable).toBe(false);
        account([identity("google", { email: "someone@gmail.com" })]);
        expect((await loadOtherSignIns())[0]?.removable).toBe(false);
    });

    it("keeps a Google account with the account's own email, letter case aside, and lets another one go", async () => {
        const own = identity("google", { email: "Owner@Shop.IQ" }, "google-own");
        const other = identity("google", { email: "someone@gmail.com" }, "google-other");
        account([identity("email", { email: "owner@shop.iq" }), own, other], "owner@shop.iq");
        const listed = await loadOtherSignIns();
        expect(listed.map(({ account: who, removable, usesAccountEmail }) => ({ who, removable, usesAccountEmail }))).toEqual([
            { who: "Owner@Shop.IQ", removable: false, usesAccountEmail: true },
            { who: "someone@gmail.com", removable: true, usesAccountEmail: false },
        ]);
    });

    it("lets a phone go from an account with no email, as long as another way in is left", async () => {
        account([identity("google", { email: "someone@gmail.com" }), identity("phone", { phone: "9647701234567" })], undefined);
        expect((await loadOtherSignIns()).map((signIn) => signIn.removable)).toEqual([true, true]);
    });

    it("lists nothing for an email-only account", async () => {
        account([identity("email", { email: "owner@shop.iq" })]);
        expect(await loadOtherSignIns()).toEqual([]);
    });

    it("throws when the auth server cannot say", async () => {
        getUser.mockResolvedValue({ data: { user: null }, error: { message: "network" } });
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
