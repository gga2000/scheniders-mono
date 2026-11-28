import { beforeEach, describe, expect, it, vi } from "vitest";

const H = vi.hoisted(() => ({ answer: null as boolean | null, asked: [] as string[] }));
vi.mock("@/lib/leaked-password", () => ({
    passwordIsLeaked: async (password: string) => {
        H.asked.push(password);
        return H.answer;
    },
}));

import { passwordCountsAsWeak, passwordReminderAt } from "./password-reminder";

describe("passwordCountsAsWeak", () => {
    beforeEach(() => {
        H.answer = null;
        H.asked = [];
    });

    it("calls the meter's weak ones weak without asking the leaked list", async () => {
        expect(await passwordCountsAsWeak("layla2024")).toBe(true);
        expect(H.asked).toEqual([]);
    });

    it("calls a fair password weak when the leaked list holds it", async () => {
        H.answer = true;
        expect(await passwordCountsAsWeak("Password1")).toBe(true);
        H.answer = false;
        expect(await passwordCountsAsWeak("Layla2024!")).toBe(false);
    });

    it("judges by strength alone when the list cannot be reached", async () => {
        H.answer = null;
        expect(await passwordCountsAsWeak("Password1")).toBe(false);
    });
});

describe("passwordReminderAt", () => {
    it("is a week on", () => {
        expect(passwordReminderAt(0)).toBe(new Date(7 * 24 * 60 * 60 * 1000).toISOString());
    });
});
