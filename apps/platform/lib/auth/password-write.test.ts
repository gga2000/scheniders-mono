import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";

const reportOrderError = vi.fn();
const reportError = vi.fn();
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: (...args: unknown[]) => reportOrderError(...args) }));
vi.mock("@/lib/report-error", () => ({ reportError: (...args: unknown[]) => reportError(...args) }));

import { allowPasswordWrite, reportRefusedPasswordWrite, withdrawPasswordWrite } from "./password-write";

type ServiceClient = Parameters<typeof allowPasswordWrite>[0];
const WRITE_ID = "66666666-6666-4666-8666-666666666666";
let answer: (call: FakeCall) => FakeResult = () => ({});
let fake = fakeServiceClient((call) => answer(call));
const service = () => fake.client as unknown as ServiceClient;

beforeEach(() => {
    vi.clearAllMocks();
    answer = (call) => (call.op === "insert" ? { data: [{ id: WRITE_ID }] } : {});
    fake = fakeServiceClient((call) => answer(call));
});

describe("password write permission", () => {
    it("clears the account's expired rows, then writes one for the account and the session, and answers its id", async () => {
        expect(await allowPasswordWrite(service(), "user-1", "session-1")).toBe(WRITE_ID);
        expect(fake.calls).toHaveLength(2);
        expect(fake.calls[0]).toMatchObject({ table: "auth_password_writes", op: "delete" });
        expect(fake.calls[0]?.filters[0]).toEqual({ method: "eq", args: ["user_id", "user-1"] });
        expect(fake.calls[0]?.filters[1]?.method).toBe("lt");
        expect(fake.calls[0]?.filters[1]?.args[0]).toBe("expires_at");
        expect(fake.calls[1]).toMatchObject({ table: "auth_password_writes", op: "insert", payload: { user_id: "user-1", session_id: "session-1" } });
    });

    it("fails loudly when it cannot clear or write", async () => {
        answer = (call) => (call.op === "insert" ? { error: { message: "db down" } } : {});
        await expect(allowPasswordWrite(service(), "user-1", "session-1")).rejects.toThrow("password write not allowed: db down");

        answer = () => ({ error: { message: "db down" } });
        fake = fakeServiceClient((call) => answer(call));
        await expect(allowPasswordWrite(service(), "user-1", "session-1")).rejects.toThrow("expired password writes not cleared: db down");
        expect(fake.calls.some((call) => call.op === "insert")).toBe(false);
    });

    it("withdraws its own row by id, and says whether it was still unused", async () => {
        answer = () => ({ data: [{ id: WRITE_ID }] });
        expect(await withdrawPasswordWrite(service(), WRITE_ID)).toBe(true);
        expect(fake.calls[0]).toMatchObject({ table: "auth_password_writes", op: "delete" });
        expect(fake.calls[0]?.filters[0]).toEqual({ method: "eq", args: ["id", WRITE_ID] });

        answer = () => ({ data: [] });
        expect(await withdrawPasswordWrite(service(), WRITE_ID)).toBe(false);
        expect(reportOrderError).not.toHaveBeenCalled();
    });

    it("reports a withdrawal that failed, and answers that it does not know", async () => {
        answer = () => ({ error: { message: "db down" } });
        expect(await withdrawPasswordWrite(service(), WRITE_ID)).toBeNull();
        expect(reportOrderError).toHaveBeenCalledTimes(1);
    });

    it("reports a refused password under the auth area's own tag", () => {
        reportRefusedPasswordWrite({ message: "Error during password storage", status: 500, code: "unexpected_failure" }, { via: "recovery" });
        expect(reportError).toHaveBeenCalledWith(expect.any(Error), {
            tags: { area: "auth", operation: "password-write-refused" },
            contexts: { password_write: { status: 500, code: "unexpected_failure", via: "recovery" } },
        });
    });
});
