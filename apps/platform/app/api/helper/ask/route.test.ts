// @vitest-environment node
import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const warned = vi.fn();
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: (...a: unknown[]) => warned(...a) }));
const kept: Promise<unknown>[] = [];
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: (run: () => Promise<unknown>) => kept.push(run()) }));
vi.mock("@/lib/job-monitor", () => ({ withFailureReport: (_name: string, handler: unknown) => handler }));
const signedIn = vi.fn();
vi.mock("@/lib/auth/require-metered-caller", () => ({ requireMeteredCaller: () => signedIn() }));
vi.mock("@/lib/helper/caller", () => ({ helperCaller: () => ({}) }));
const key = vi.fn();
const take = vi.fn();
const close = vi.fn();
vi.mock("@/lib/helper/access", () => ({ helperApiKey: () => key(), takeQuestion: (...a: unknown[]) => take(...a), closeQuestion: (...a: unknown[]) => close(...a) }));
const answer = vi.fn();
vi.mock("@/lib/helper/answer", () => ({ answerQuestion: (input: unknown) => answer(input) }));

import { POST } from "./route";

const ask = (body: unknown = { question: "شلون الشغل؟", history: [], playApp: false }) =>
    POST(new NextRequest("http://localhost/api/helper/ask", { method: "POST", body: JSON.stringify(body) }));
const tokens = { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 };

beforeEach(() => {
    vi.clearAllMocks();
    signedIn.mockResolvedValue({ ok: true, tenantId: "shop-a", userId: "u1" });
    key.mockReturnValue("k");
    take.mockResolvedValue({ ok: true, id: "q1", used: 5, limit: 30 });
    answer.mockResolvedValue({ outcome: "answered", tokens, costMicroUsd: 900, tools: [], nothing: true });
    close.mockResolvedValue(undefined);
    kept.length = 0;
});

describe("asking the helper", () => {
    it("asks no model when the platform's switch is off", async () => {
        key.mockReturnValue(null);
        const response = await ask();
        expect(response.status).toBe(403);
        expect(await response.json()).toEqual({ error: "off" });
        expect(take).not.toHaveBeenCalled();
    });

    it.each([["off", 403], ["limit", 429], ["day", 429], ["paused", 429]])("asks no model when the shop is refused: %s", async (reason, status) => {
        take.mockResolvedValue({ ok: false, reason });
        const response = await ask();
        expect(response.status).toBe(status);
        expect(await response.json()).toEqual({ error: reason });
        expect(answer).not.toHaveBeenCalled();
        expect(warned).toHaveBeenCalledTimes(reason === "paused" ? 1 : 0);
    });

    it("counts nothing for a signed-out caller or a bad body", async () => {
        expect((await ask({ question: "" })).status).toBe(400);
        signedIn.mockResolvedValue({ ok: false, response: NextResponse.json({}, { status: 401 }) });
        expect((await ask()).status).toBe(401);
        expect(take).not.toHaveBeenCalled();
    });

    it("counts the shop from the session, and gives a failed question back only when it cost nothing", async () => {
        const read = async () => (await (await ask()).text()).trim().split("\n").map((line) => JSON.parse(line));
        expect(await read()).toEqual([{ type: "done", used: 5, limit: 30, nothing: true }]);
        expect(take).toHaveBeenCalledWith("shop-a", "u1");
        answer.mockResolvedValue({ outcome: "failed", tokens, costMicroUsd: 0, tools: [], nothing: false });
        expect(await read()).toEqual([{ type: "done", used: 4, limit: 30, nothing: false }]);
        expect(close).toHaveBeenLastCalledWith("q1", { outcome: "failed", tokens, costMicroUsd: 0, tools: [], nothing: false });
        answer.mockResolvedValue({ outcome: "failed", tokens, costMicroUsd: 900, tools: [], nothing: false });
        expect(await read()).toEqual([{ type: "done", used: 5, limit: 30, nothing: false }]);
    });

    it("keeps the server up until the cost is written, even when the person left", async () => {
        let answered: (result: unknown) => void = () => {};
        answer.mockReturnValue(new Promise((done) => (answered = done)));
        const response = await ask();
        await response.body?.cancel();
        answered({ outcome: "answered", tokens, costMicroUsd: 900, tools: [], nothing: false });
        await Promise.all(kept);
        expect(close).toHaveBeenCalledTimes(1);
    });
});
