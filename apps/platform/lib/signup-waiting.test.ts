// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgetWaitingSignup, keepWaitingSignup, readWaitingSignup } from "./signup-waiting";

const waiting = { email: "zainab@example.com", phone: "07701234567", ticket: { userId: "u1", ticket: "t1" }, shop: { name: "زينب", slug: "zainab" } };

describe("the waiting page after a refresh", () => {
    beforeEach(() => {
        sessionStorage.clear();
        vi.useRealTimers();
    });

    it("comes back as it was, until it is forgotten", () => {
        keepWaitingSignup(waiting);
        expect(readWaitingSignup()).toMatchObject(waiting);
        forgetWaitingSignup();
        expect(readWaitingSignup()).toBeNull();
    });

    it("is gone after a day, and when what is stored cannot be read", () => {
        keepWaitingSignup(waiting);
        vi.useFakeTimers({ now: Date.now() + 25 * 60 * 60_000 });
        expect(readWaitingSignup()).toBeNull();
        sessionStorage.setItem("fermi.signup.waiting", "{broken");
        expect(readWaitingSignup()).toBeNull();
    });
});
