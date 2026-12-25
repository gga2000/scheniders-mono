// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Server vars are read only where there is no `window`, so this file runs on node.

const SHOP = "44444444-4444-4444-8444-444444444444";

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

describe("the switches of the AI product photos", () => {
    it("are off for every shop, with no AI chosen, until somebody sets them", async () => {
        vi.stubEnv("AI_PHOTO_TENANT_IDS", "");
        vi.stubEnv("AI_PHOTO_PROVIDER", "");
        const { env } = await import("./env");
        expect(env.AI_PHOTO_TENANT_IDS).toBeUndefined();
        expect(env.AI_PHOTO_PROVIDER).toBeUndefined();
    });

    it.each([SHOP, "*"])("take a list of shops or all of them: %s", async (value) => {
        vi.stubEnv("AI_PHOTO_TENANT_IDS", value);
        vi.stubEnv("AI_PHOTO_PROVIDER", "muse");
        const { env } = await import("./env");
        expect(env).toMatchObject({ AI_PHOTO_TENANT_IDS: value, AI_PHOTO_PROVIDER: "muse" });
    });

    it.each([["AI_PHOTO_TENANT_IDS", "all"], ["AI_PHOTO_PROVIDER", "nano-banana"]])("stop the server from starting on a typing mistake: %s=%s", async (name, value) => {
        vi.stubEnv(name, value);
        await expect(import("./env")).rejects.toThrow(name);
    });
});
