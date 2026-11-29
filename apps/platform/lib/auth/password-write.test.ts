import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";

const reportOrderError = vi.fn();
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: (...args: unknown[]) => reportOrderError(...args) }));

import { allowPasswordWrite, withdrawPasswordWrites } from "./password-write";

type ServiceClient = Parameters<typeof allowPasswordWrite>[0];
let answer: (call: FakeCall) => FakeResult = () => ({});
let fake = fakeServiceClient((call) => answer(call));
const service = () => fake.client as unknown as ServiceClient;

beforeEach(() => {
    vi.clearAllMocks();
    answer = () => ({});
    fake = fakeServiceClient((call) => answer(call));
});

describe("password write permission", () => {
    it("writes one row for the account, and fails loudly when it cannot", async () => {
        await allowPasswordWrite(service(), "user-1");
        expect(fake.calls).toEqual([{ table: "auth_password_writes", op: "insert", payload: { user_id: "user-1" }, filters: [] }]);

        answer = () => ({ error: { message: "db down" } });
        await expect(allowPasswordWrite(service(), "user-1")).rejects.toThrow("password write not allowed: db down");
    });

    it("withdraws every row of the account, and only reports a failure to", async () => {
        await withdrawPasswordWrites(service(), "user-1");
        expect(fake.calls[0]).toMatchObject({ table: "auth_password_writes", op: "delete", filters: [{ method: "eq", args: ["user_id", "user-1"] }] });

        answer = () => ({ error: { message: "db down" } });
        await withdrawPasswordWrites(service(), "user-1");
        expect(reportOrderError).toHaveBeenCalledTimes(1);
    });
});
