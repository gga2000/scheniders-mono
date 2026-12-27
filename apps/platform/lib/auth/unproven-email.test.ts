import { beforeEach, describe, expect, it, vi } from "vitest";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

const changeSignupEmail = vi.fn();
const reportOrderError = vi.fn();
vi.mock("@/lib/signup-fix", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/signup-fix")>()),
    changeSignupEmail: (...args: unknown[]) => changeSignupEmail(...args),
}));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: (...args: unknown[]) => reportOrderError(...args) }));

import {
    changeUnprovenEmail,
    claimUnprovenAccount,
    emailUnprovenRefusal,
    mailConfirmLinkAgain,
    mailSignupLink,
    openUnprovenAccount,
    proveEmailByLink,
} from "./unproven-email";

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;
type Refusal = { status?: number; code?: string; message: string };

const USER = "a0000000-0000-4000-8000-000000000001";
const ACCOUNT = { userId: USER, email: "shop@gmail.com" };
const RETURN = "https://app.test/back";

/** A service client that records, in order, what it was asked. */
function fakeDb(answers: { rpc?: Record<string, unknown>; rpcError?: string; resendError?: Refusal | null } = {}) {
    const asked: string[] = [];
    const db = {
        rpc: async (name: string, args: Record<string, unknown>) => {
            asked.push(`${name} ${Object.values(args).join(" ")}`);
            if (answers.rpcError) return { data: null, error: { message: answers.rpcError } };
            return { data: answers.rpc?.[name] ?? true, error: null };
        },
        auth: {
            resend: async (mail: { email: string; options: { emailRedirectTo: string } }) => {
                asked.push(`mail ${mail.email} back to ${mail.options.emailRedirectTo}`);
                return { data: {}, error: answers.resendError ?? null };
            },
        },
    };
    return { db: db as unknown as ServiceClient, asked };
}

describe("an account whose email nobody has proven", () => {
    beforeEach(() => vi.clearAllMocks());

    it("opens, and says so when it is not one of those", async () => {
        const { db, asked } = fakeDb();
        expect(await openUnprovenAccount(db, USER)).toBe(true);
        expect(asked).toEqual([`auth_open_unproven_account ${USER}`]);
        expect(await openUnprovenAccount(fakeDb({ rpc: { auth_open_unproven_account: false } }).db, USER)).toBe(false);
        await expect(openUnprovenAccount(fakeDb({ rpcError: "down" }).db, USER)).rejects.toThrow(/not opened: down/);
    });

    it("gets its link again: closed for the moment of the mail, and open after it", async () => {
        const { db, asked } = fakeDb();
        expect(await mailConfirmLinkAgain(db, ACCOUNT, RETURN)).toEqual({ sent: true });
        expect(asked).toEqual([
            `auth_close_unproven_account ${USER} false`,
            `mail shop@gmail.com back to ${RETURN}`,
            `auth_open_unproven_account ${USER}`,
        ]);
    });

    it("is open again when the mail is refused, with how long to wait when the auth server says", async () => {
        const pause = fakeDb({ resendError: { status: 429, message: "you can only request this after 42 seconds." } });
        expect(await mailConfirmLinkAgain(pause.db, ACCOUNT, RETURN)).toEqual({ sent: false, waitSeconds: 42 });
        expect(pause.asked.at(-1)).toBe(`auth_open_unproven_account ${USER}`);

        const down = fakeDb({ resendError: { status: 500, message: "smtp down" } });
        expect(await mailConfirmLinkAgain(down.db, ACCOUNT, RETURN)).toEqual({ sent: false, error: new Error("Confirm mail not sent: smtp down") });
        expect(down.asked.at(-1)).toBe(`auth_open_unproven_account ${USER}`);
    });

    it("mails nothing once the email is proven", async () => {
        const { db, asked } = fakeDb({ rpc: { auth_close_unproven_account: false } });
        expect(await mailConfirmLinkAgain(db, ACCOUNT, RETURN)).toEqual({ sent: false, proven: true });
        expect(await changeUnprovenEmail(db, { userId: USER, from: "a@x.iq", to: "b@x.iq" }, RETURN)).toEqual({ ok: false, confirmed: true });
        expect(asked).toEqual([`auth_close_unproven_account ${USER} false`, `auth_close_unproven_account ${USER} true`]);
        expect(changeSignupEmail).not.toHaveBeenCalled();
    });

    it("moves to another address the same way, and is open again when the move breaks", async () => {
        const move = { userId: USER, from: "shop@gmial.com", to: "shop@gmail.com" };
        const { db, asked } = fakeDb();
        changeSignupEmail.mockResolvedValueOnce({ ok: true });
        expect(await changeUnprovenEmail(db, move, RETURN)).toEqual({ ok: true });
        expect(changeSignupEmail).toHaveBeenCalledWith(db, move, RETURN);
        changeSignupEmail.mockRejectedValueOnce(new Error("half moved"));
        await expect(changeUnprovenEmail(db, move, RETURN)).rejects.toThrow("half moved");
        // A new address is mailed without the pause the old one still has.
        const oneMove = [`auth_close_unproven_account ${USER} true`, `auth_open_unproven_account ${USER}`];
        expect(asked).toEqual([...oneMove, ...oneMove]);
    });
});

describe("the first mail of a new account", () => {
    beforeEach(() => vi.clearAllMocks());

    it("never breaks the sign-up: a failure is reported and answered", async () => {
        expect(await mailSignupLink(fakeDb().db, "shop@gmail.com", RETURN)).toBe(true);
        expect(reportOrderError).not.toHaveBeenCalled();
        expect(await mailSignupLink(fakeDb({ resendError: { message: "smtp down" } }).db, "shop@gmail.com", RETURN)).toBe(false);
        expect(reportOrderError).toHaveBeenCalledTimes(1);
    });
});

describe("a pressed link", () => {
    it.each([{ link: "proven", user_id: USER }, { link: "stale" }, { link: "unknown" }])("answers %o as the database does", async (pressed) => {
        const { db, asked } = fakeDb({ rpc: { auth_prove_email_by_link: pressed } });
        expect(await proveEmailByLink(db, "token")).toEqual(pressed);
        expect(asked).toEqual(["auth_prove_email_by_link token"]);
    });

    it("throws on an answer it does not know, so a link is never taken for proof by mistake", async () => {
        await expect(proveEmailByLink(fakeDb({ rpc: { auth_prove_email_by_link: { link: "proven" } } }).db, "token")).rejects.toThrow();
        await expect(proveEmailByLink(fakeDb({ rpcError: "down" }).db, "token")).rejects.toThrow(/not checked: down/);
    });
});

describe("the address's own Google account", () => {
    it("claims the account for one session", async () => {
        const { db, asked } = fakeDb();
        expect(await claimUnprovenAccount(db, USER, "s1")).toBe(true);
        expect(asked).toEqual([`auth_claim_unproven_account ${USER} s1`]);
        await expect(claimUnprovenAccount(fakeDb({ rpcError: "down" }).db, USER, "s1")).rejects.toThrow(/not claimed: down/);
    });
});

describe("what waits for the email", () => {
    it("is refused with the code the pages open the confirm window on", async () => {
        const refusal = emailUnprovenRefusal();
        expect(refusal.status).toBe(403);
        expect(await refusal.json()).toMatchObject({ success: false, code: "email_unproven" });
    });
});
