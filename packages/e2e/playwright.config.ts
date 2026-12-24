import { defineConfig } from "@playwright/test";

/**
 * The backend (stack/up.sh) and the three apps (stack/apps.sh) must be running.
 * Every test makes its own shop, so they all run at once and in any order.
 */
export default defineConfig({
    testDir: "./specs",
    snapshotPathTemplate: "{testDir}/../pictures/{arg}{ext}",
    outputDir: "./test-results",
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    // No second chances: a test that needs a retry is a bug in it or in the app.
    retries: 0,
    workers: process.env.CI ? 4 : 3,
    timeout: 90_000,
    expect: {
        timeout: 15_000,
        toHaveScreenshot: { animations: "disabled", caret: "hide", scale: "css", maxDiffPixelRatio: 0.002 },
    },
    reporter: process.env.CI ? [["github"], ["list"], ["html", { open: "never" }]] : [["list"]],
    use: {
        locale: "ar-IQ",
        timezoneId: "Asia/Baghdad",
        actionTimeout: 15_000,
        screenshot: "only-on-failure",
        trace: "off",
        // For a machine that already has Chromium somewhere else.
        launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH },
    },
});
