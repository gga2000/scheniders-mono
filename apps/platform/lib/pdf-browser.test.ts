// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser, Page } from "puppeteer-core";
import { describe, expect, it, vi } from "vitest";
import { browserEnv, lockDownPage, safeChromeArgs } from "./pdf-browser";

/**
 * Security audit 24 Dec 2026, F-01: a label's HTML could open a second
 * window the address allowlist never saw, and read addresses inside our
 * network through it.
 */
function fakePage() {
    const order: string[] = [];
    const handlers: Record<string, (arg: never) => void> = {};
    const target = { type: () => "page" };
    const page = {
        setJavaScriptEnabled: vi.fn(async (on: boolean) => void order.push(`scripts:${on}`)),
        setRequestInterception: vi.fn(async (on: boolean) => void order.push(`intercept:${on}`)),
        on: (event: string, handler: (arg: never) => void) => void (handlers[event] = handler),
        target: () => target,
    };
    const browser = { on: (event: string, handler: (arg: never) => void) => void (handlers[event] = handler) };
    return { page: page as unknown as Page, browser: browser as unknown as Browser, handlers, order, target };
}

describe("lockDownPage", () => {
    it("turns scripts off and checks every address", async () => {
        const { page, browser, handlers, order } = fakePage();
        await lockDownPage(browser, page);
        expect(order).toEqual(["scripts:false", "intercept:true"]);

        const inside = { url: () => "http://127.0.0.1:9001/x", continue: vi.fn(), abort: vi.fn() };
        handlers.request(inside as never);
        expect(inside.abort).toHaveBeenCalled();
        expect(inside.continue).not.toHaveBeenCalled();

        const font = { url: () => "https://fonts.gstatic.com/a.woff2", continue: vi.fn(), abort: vi.fn() };
        handlers.request(font as never);
        expect(font.continue).toHaveBeenCalled();
    });

    it("closes any other window, never its own", async () => {
        const { page, browser, handlers, target } = fakePage();
        await lockDownPage(browser, page);
        const close = vi.fn(async () => undefined);
        handlers.targetcreated({ type: () => "page", page: async () => ({ close }) } as never);
        await vi.waitFor(() => expect(close).toHaveBeenCalledTimes(1));
        handlers.targetcreated(target as never);
        expect(close).toHaveBeenCalledTimes(1);
    });
});

describe("how Chrome starts", () => {
    it("keeps its same-origin rules", () => {
        expect(safeChromeArgs(["--no-sandbox", "--disable-web-security", "--allow-running-insecure-content"])).toEqual(["--no-sandbox"]);
    });

    it("gets no key or token from the server's environment", () => {
        expect(
            browserEnv({ PATH: "/bin", HOME: "/tmp", LD_LIBRARY_PATH: "/tmp/al2023/lib", FONTCONFIG_PATH: "/tmp/fonts", SUPABASE_SERVICE_ROLE_KEY: "x", CRON_SECRET: "x", AWS_SESSION_TOKEN: "x" }),
        ).toEqual({ PATH: "/bin", HOME: "/tmp", LD_LIBRARY_PATH: "/tmp/al2023/lib", FONTCONFIG_PATH: "/tmp/fonts" });
    });

    it("is started from this one file only", () => {
        const root = join(__dirname, "..");
        const users: string[] = [];
        for (const dir of ["app", "lib", "components"]) {
            for (const file of readdirSync(join(root, dir), { recursive: true, encoding: "utf8" })) {
                if (!/\.tsx?$/.test(file) || /\.test\.tsx?$/.test(file)) continue;
                if (/from ["']puppeteer|import\(["']puppeteer/.test(readFileSync(join(root, dir, file), "utf8"))) users.push(`${dir}/${file}`);
            }
        }
        expect(users).toEqual(["lib/pdf-browser.ts"]);
    });
});
