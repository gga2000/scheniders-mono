import puppeteer, { type Browser, type Page } from "puppeteer-core";
import { isAllowedPdfRequest } from "@/lib/pdf-request-allowlist";

/**
 * The one way a server route starts Chrome to print a page.
 *
 * The HTML may come from a caller (labels), so the page is treated as
 * hostile. Request interception covers the main page only: a script could
 * open a second window that the allowlist never saw, read addresses inside
 * our network and send the answers out (security audit 24 Dec 2026, F-01).
 * So scripts are off (every document we print is static), windows opened any
 * other way are closed, Chrome keeps its same-origin rules, and it starts
 * without the server's secrets in its environment.
 */

const IS_DEV = process.env.NODE_ENV === "development";

// Common Chrome paths on macOS for local development
const LOCAL_CHROME_PATHS = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
];

async function localChromePath(): Promise<string> {
    const fs = await import("fs");
    for (const p of LOCAL_CHROME_PATHS) {
        // p is an absolute Mac path outside the repo. Without the ignore hint the
        // file tracer cannot tell what p is and packs the whole merchant app
        // (about 25 MB) into this route's function on every deploy.
        if (fs.existsSync(/* turbopackIgnore: true */ p)) return p;
    }
    throw new Error("No local Chrome/Chromium found. Install Google Chrome for local PDF generation.");
}

/** Flags the packaged Chromium turns on that let one site read another. */
const UNSAFE_FLAGS = new Set(["--disable-web-security", "--allow-running-insecure-content"]);

export function safeChromeArgs(args: readonly string[]): string[] {
    return args.filter((arg) => !UNSAFE_FLAGS.has(arg));
}

/** What Chrome needs to start and find its fonts. Everything else (keys, tokens) stays with the server. */
const BROWSER_ENV = /^(PATH|HOME|TMPDIR|TZ|LANG|LC_[A-Z]+|LD_LIBRARY_PATH|FONTCONFIG_[A-Z]+|XDG_[A-Z_]+)$/;

export function browserEnv(env: Record<string, string | undefined>): Record<string, string | undefined> {
    return Object.fromEntries(Object.entries(env).filter(([name]) => BROWSER_ENV.test(name)));
}

async function launch(): Promise<Browser> {
    if (IS_DEV) {
        return puppeteer.launch({
            executablePath: await localChromePath(),
            headless: true,
            args: ["--no-sandbox", "--disable-setuid-sandbox"],
            env: browserEnv(process.env),
        });
    }
    const chromium = (await import("@sparticuz/chromium")).default;
    // executablePath() unpacks Chromium and sets the font and library paths
    // it needs, so the environment is read after it.
    const executablePath = await chromium.executablePath();
    return puppeteer.launch({
        args: safeChromeArgs(chromium.args),
        executablePath,
        headless: true,
        env: browserEnv(process.env),
    });
}

/** Scripts off and only allowed addresses, before any HTML is loaded. */
export async function lockDownPage(browser: Browser, page: Page): Promise<void> {
    await page.setJavaScriptEnabled(false);
    await page.setRequestInterception(true);
    page.on("request", (request) => {
        if (isAllowedPdfRequest(request.url())) void request.continue();
        else void request.abort("blockedbyclient");
    });
    browser.on("targetcreated", (target) => {
        if (target.type() !== "page" || target === page.target()) return;
        // Already closing is fine: the window is gone either way.
        target.page().then((extra) => extra?.close()).catch(() => undefined);
    });
}

/** Prints static HTML in a locked-down page; Chrome is closed whatever happens. */
export async function renderPdf(html: string, print: (page: Page) => Promise<Uint8Array>): Promise<Uint8Array> {
    const browser = await launch();
    try {
        const page = await browser.newPage();
        await lockDownPage(browser, page);
        // Wait for the fonts (Google Fonts) and inline pictures to load.
        // The files a stylesheet names start downloading after "load", so the
        // page is ready only once nothing has been downloading for half a second.
        await page.setContent(html, { waitUntil: ["load", "domcontentloaded"] });
        await page.waitForNetworkIdle({ idleTime: 500, concurrency: 0 });
        await page.evaluateHandle("document.fonts.ready");
        return await print(page);
    } finally {
        await browser.close();
    }
}
