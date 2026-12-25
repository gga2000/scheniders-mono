import { writeFile } from "node:fs/promises";
import { expect, test as base, type Browser, type BrowserContext, type Locator, type Page, type Request } from "@playwright/test";
import { ADMIN_URL, PLATFORM_URL } from "./backend";
import { openAs, type Session } from "./session";
import { uniqueAddress } from "./shop";

export { expect };

const DESKTOP = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

/** Vercel serves this script in production only. The answer it gives is checked by the server, which says "human" off Vercel. */
const BOT_CHECK = /\/149e9513-01fa-4fb0-aad4-566afd725d1b\//;

export interface People {
    /** A merchant or staff member of a shop, at a computer. */
    merchant: (session: Session) => Promise<Page>;
    /** The same person on a phone. */
    merchantOnPhone: (session: Session) => Promise<Page>;
    /** Someone from the Fermi team in the staff console. */
    staff: (session: Session) => Promise<Page>;
    /** Someone on a phone with no account. */
    shopper: () => Promise<Page>;
    /** Someone at a computer with no account. */
    visitor: () => Promise<Page>;
}

/**
 * What each page asked the server, what it was told, and the errors it wrote,
 * with times. Kept only when the test fails: a failure that comes once in fifty
 * runs has to explain itself.
 */
function keepDiary(page: Page, diary: string[]): void {
    const started = Date.now();
    const note = (text: string) => diary.push(`${new Date().toISOString().slice(11, 23)} +${Date.now() - started}ms ${text}`);
    const asked = (request: Request) => {
        const { pathname, search } = new URL(request.url());
        const isData = /\/(rest\/v1|api)\//.test(pathname) || request.method() !== "GET";
        return isData && !pathname.startsWith("/auth/") ? `${request.method()} ${pathname}${search}`.slice(0, 300) : null;
    };
    page.on("framenavigated", (frame) => frame === page.mainFrame() && note(`page ${frame.url()}`));
    page.on("console", (message) => message.type() === "error" && !message.text().includes("/realtime/") && note(`console ${message.text().slice(0, 300)}`));
    page.on("request", (request) => {
        const call = asked(request);
        if (call) note(`> ${call} ${request.postData()?.slice(0, 300) ?? ""}`);
    });
    page.on("requestfailed", (request) => {
        const call = asked(request);
        if (call) note(`x ${call} ${request.failure()?.errorText ?? ""}`);
    });
    page.on("response", (response) => {
        const call = asked(response.request());
        if (call) note(`< ${response.status()} ${call}`);
    });
}

/** Nothing a page asks for may leave this machine, and a page that throws fails its test. */
async function guarded(context: BrowserContext, crashes: string[], diary: string[]): Promise<Page> {
    await context.route(
        (url) => url.hostname !== "localhost" && !url.hostname.endsWith(".localhost"),
        (route) => route.abort("blockedbyclient"),
    );
    await context.route(/\/_vercel\//, (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
    await context.route(BOT_CHECK, (route) => route.fulfill({ contentType: "text/javascript", body: "window.V_C.push({ b: 1 });" }));
    const page = await context.newPage();
    page.on("pageerror", (error) => crashes.push(`${page.url()}: ${error.message}`));
    keepDiary(page, diary);
    return page;
}

export const test = base.extend<{ people: People }>({
    people: async ({ browser }: { browser: Browser }, use, info) => {
        const open: BrowserContext[] = [];
        const crashes: string[] = [];
        const diary: string[] = [];
        const enter = async (options: Parameters<Browser["newContext"]>[0], session?: Session): Promise<Page> => {
            const context = await browser.newContext({ locale: "ar-IQ", timezoneId: "Asia/Baghdad", ...options });
            open.push(context);
            if (session) await openAs(context, session);
            return guarded(context, crashes, diary);
        };
        await use({
            merchant: (session) => enter({ ...DESKTOP, baseURL: PLATFORM_URL }, session),
            merchantOnPhone: (session) => enter({ ...PHONE, baseURL: PLATFORM_URL }, session),
            staff: (session) => enter({ ...DESKTOP, baseURL: ADMIN_URL, locale: "en-GB" }, session),
            shopper: async () => {
                const page = await enter(PHONE);
                // The store takes a few orders at a time from one address, so every shopper has their own.
                const address = uniqueAddress();
                await page.context().route(/^http:\/\/[^/]+\.localhost:3001\/api\//, (route) => route.fallback({ headers: { ...route.request().headers(), "x-forwarded-for": address } }));
                return page;
            },
            visitor: () => enter({ ...DESKTOP, baseURL: PLATFORM_URL }),
        });
        if (info.status !== info.expectedStatus) await writeFile(info.outputPath("diary.txt"), diary.join("\n"));
        await Promise.all(open.map((context) => context.close()));
        expect(crashes, "errors thrown inside the pages").toEqual([]);
    },
});

/** Types the way a person does: a field that is not open yet cannot be clicked, so this waits for it. */
export async function type(field: Locator, value: string): Promise<void> {
    await field.click();
    await field.fill(value);
}
