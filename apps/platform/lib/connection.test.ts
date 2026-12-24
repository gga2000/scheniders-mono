import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    connectionState,
    isConnectionFailure,
    noteServerAnswered,
    noteServerUnreachable,
    resendUntilAnswered,
    setConnectionProbe,
    subscribeConnection,
    waitForConnection,
} from "./connection";

beforeEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    noteServerAnswered();
});

describe("connectionState", () => {
    it("takes two lost requests in a row as a dead line, and one answer as its return", () => {
        const heard: string[] = [];
        const stop = subscribeConnection(() => heard.push(connectionState()));
        noteServerUnreachable();
        expect(connectionState()).toBe("online");
        noteServerUnreachable();
        expect(connectionState()).toBe("unreachable");
        noteServerAnswered();
        stop();
        expect(heard).toEqual(["unreachable", "online"]);
    });

    it("says offline when the device itself has no network", () => {
        vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
        expect(connectionState()).toBe("offline");
    });

    it("looks for the line's return only while it is down", () => {
        vi.useFakeTimers();
        const probe = vi.fn(async () => undefined);
        setConnectionProbe(probe);
        noteServerUnreachable();
        noteServerUnreachable();
        vi.advanceTimersByTime(20_000);
        expect(probe).toHaveBeenCalledTimes(2);
        noteServerAnswered();
        vi.advanceTimersByTime(60_000);
        expect(probe).toHaveBeenCalledTimes(2);
    });

    it("waits for the line, but not for ever", async () => {
        vi.useFakeTimers();
        noteServerUnreachable();
        noteServerUnreachable();
        const back = vi.fn();
        void waitForConnection(30_000).then(back);
        await vi.advanceTimersByTimeAsync(5_000);
        expect(back).not.toHaveBeenCalled();
        noteServerAnswered();
        await vi.advanceTimersByTimeAsync(0);
        expect(back).toHaveBeenCalledTimes(1);

        noteServerUnreachable();
        noteServerUnreachable();
        const gaveUp = vi.fn();
        void waitForConnection(30_000).then(gaveUp);
        await vi.advanceTimersByTimeAsync(30_000);
        expect(gaveUp).toHaveBeenCalledTimes(1);
    });
});

describe("isConnectionFailure", () => {
    it.each([
        [new TypeError("Failed to fetch")],
        [new TypeError("Load failed")],
        [new TypeError("NetworkError when attempting to fetch resource.")],
        [{ message: "TypeError: Failed to fetch", code: "" }],
        [{ message: "AbortError: Supabase request timed out after 10s", code: "20" }],
        [Object.assign(new Error("Failed to fetch"), { name: "AuthRetryableFetchError" })],
        [new Error("An unexpected response was received from the server.")],
    ])("no answer: %o", (error) => expect(isConnectionFailure(error)).toBe(true));

    it.each([[new Error("CONFLICT_DETECTED")], [{ message: "permission denied", code: "42501" }], [null], ["Failed to fetch"]])(
        "an answer, or not an error: %o",
        (error) => expect(isConnectionFailure(error)).toBe(false),
    );
});

describe("resendUntilAnswered", () => {
    it("sends again while there is no answer", async () => {
        const send = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValue("saved");
        await expect(resendUntilAnswered(send, { waits: [0, 0] })).resolves.toBe("saved");
        expect(send.mock.calls).toEqual([[0], [1]]);
    });

    it("throws a refusal at once and the last failure after the last try", async () => {
        const refused = vi.fn().mockRejectedValue(new Error("no permission"));
        await expect(resendUntilAnswered(refused, { waits: [0, 0] })).rejects.toThrow("no permission");
        expect(refused).toHaveBeenCalledTimes(1);
        const lost = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
        await expect(resendUntilAnswered(lost, { waits: [0, 0] })).rejects.toThrow("Failed to fetch");
        expect(lost).toHaveBeenCalledTimes(3);
    });
});
