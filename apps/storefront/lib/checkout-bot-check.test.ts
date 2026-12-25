import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const verdict = { isBot: false, isHuman: true, isVerifiedBot: false, bypassed: false };
const checkBotId = vi.hoisted(() => vi.fn());
vi.mock("botid/server", () => ({ checkBotId }));

import { BOT_CHECK_TIMEOUT_MS, checkoutIsBot } from "./checkout-bot-check";

beforeEach(() => {
  checkBotId.mockImplementation(async () => verdict);
});

afterEach(() => {
  verdict.isBot = false;
  vi.unstubAllEnvs();
});

describe("checkoutIsBot", () => {
  it("lets a human through", async () => {
    expect(await checkoutIsBot("t1")).toBe(false);
  });

  it("refuses a bot by default", async () => {
    verdict.isBot = true;
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await checkoutIsBot("t1")).toBe(true);
  });

  it("only logs a bot in monitor mode", async () => {
    verdict.isBot = true;
    vi.stubEnv("STOREFRONT_BOTID_MODE", "monitor");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await checkoutIsBot("t1")).toBe(false);
    expect(warn).toHaveBeenCalled();
  });

  // The service down, or not answering, must not stop every store's sales.
  it("lets the order through when the bot service fails, and says so in the log", async () => {
    checkBotId.mockRejectedValue(new TypeError("fetch failed"));
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await checkoutIsBot("t1")).toBe(false);
    expect(error).toHaveBeenCalledTimes(1);
  });

  it("does not wait longer than the limit for it", async () => {
    vi.useFakeTimers();
    checkBotId.mockReturnValue(new Promise(() => {}));
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const asked = checkoutIsBot("t1");
    await vi.advanceTimersByTimeAsync(BOT_CHECK_TIMEOUT_MS);
    expect(await asked).toBe(false);
    expect(error).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
