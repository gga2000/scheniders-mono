#!/usr/bin/env node
// Takes the pictures of the store looks for the merchant's wall of looks
// (/store/looks and the first setup), from each look's preview shop.
//
//   node scripts/look-pictures.mjs t4_dar t4_sella    these looks
//   node scripts/look-pictures.mjs                    every look
//
// It starts the storefront by itself, with an empty environment: a preview
// shop needs no database and no key. A storefront that already runs can be
// used instead: LOOK_PICTURES_PORT=3001 node scripts/look-pictures.mjs ...
//
// Each look gets three files in apps/platform/public/looks:
//   <look id>.webp        its home page on a phone, long, for the glide
//   <look id>-top.webp    the first screen of the same picture, for the wall
//   <look id>-wide.webp   its first screen on a computer
// and the colour most of that first screen has, in
// apps/platform/lib/look-shops/grounds.json: it holds the picture's place
// until it comes, and stands behind the look's phone.
// apps/platform/lib/look-shops/look-pictures.test.ts fails while one is missing.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const STORE = join(ROOT, "apps/storefront");
const OUT = join(ROOT, "apps/platform/public/looks");
const GROUNDS = join(ROOT, "apps/platform/lib/look-shops/grounds.json");

// The browser of the test suite, and the picture tool Next itself uses.
const { chromium } = createRequire(join(ROOT, "packages/e2e/package.json"))("@playwright/test");
const sharp = createRequire(createRequire(join(STORE, "package.json")).resolve("next"))("sharp");
const CLOUD_CHROMIUM = "/opt/pw-browsers/chromium";

const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1280, height: 800 };
const WIDE_WIDTH = 960;
/** Twice the widest card on the wall. */
const PICTURE_WIDTH = 560;
/** The first screen, in the shape of a card on the wall. */
const TOP_HEIGHT = 656;
/** The long picture stops where a part of the page ends, between these two. */
const LONG_FROM = 2600;
const LONG_TO = 3600;
const px = (css) => Math.round((css * PICTURE_WIDTH) / PHONE.width);
/** What the pages take for now: a look that follows the hour shows its day. */
const MORNING = new Date("2026-12-25T10:09:00+03:00");

const EVERY_LOOK = Object.keys(JSON.parse(readFileSync(join(STORE, "lib/look-shops/shops/index.json"), "utf8")));
const asked = process.argv.slice(2);
const unknown = asked.filter((id) => !EVERY_LOOK.includes(id));
if (unknown.length > 0) {
    console.error(`No preview shop for ${unknown.join(", ")}. Make it first: pnpm exec vitest run apps/platform/lib/look-shops -u`);
    process.exit(1);
}
const looks = asked.length > 0 ? asked : EVERY_LOOK;

const freePort = () =>
    new Promise((resolve, reject) => {
        const probe = createServer().once("error", reject);
        probe.listen(0, () => {
            const { port } = probe.address();
            probe.close(() => resolve(port));
        });
    });

/** Starts the storefront and waits until it answers. */
async function openStore() {
    const port = await freePort();
    const passed = ["PATH", "HOME", "HTTPS_PROXY", "NO_PROXY", "NODE_EXTRA_CA_CERTS"].filter((name) => process.env[name]);
    const store = spawn("node_modules/.bin/next", ["dev", "--port", String(port)], {
        cwd: STORE,
        detached: true,
        stdio: ["ignore", "pipe", "pipe"],
        env: {
            ...Object.fromEntries(passed.map((name) => [name, process.env[name]])),
            NODE_ENV: "development",
            NEXT_TELEMETRY_DISABLED: "1",
            NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:9",
            NEXT_PUBLIC_SUPABASE_ANON_KEY: "none",
            SUPABASE_SERVICE_ROLE_KEY: "none",
            NEXT_PUBLIC_ROOT_DOMAIN: `localhost:${port}`,
        },
    });
    let said = "";
    for (const stream of [store.stdout, store.stderr]) stream.on("data", (chunk) => (said = (said + chunk).slice(-4000)));
    const close = () => {
        // The whole group: next starts workers of its own.
        try {
            process.kill(-store.pid, "SIGTERM");
        } catch {
            // It is gone already.
        }
    };
    for (let i = 0; i < 240; i++) {
        if (store.exitCode !== null) break;
        const up = await fetch(`http://127.0.0.1:${port}/favicon.ico`).then(() => true, () => false);
        if (up) return { port, close };
        await new Promise((r) => setTimeout(r, 500));
    }
    close();
    throw new Error(`The storefront did not start:\n${said}`);
}

/** Runs in the page: walks down it once so that every photo has started to
 *  come. Says where the picture ends, the places in between where one part or
 *  one pinned scene hands over to the next, and for each pinned scene where
 *  it ends and where the shopper last sees it whole. */
async function walkDown({ step, from, to }) {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let y = 0; y < Math.min(to, document.documentElement.scrollHeight); y += step) {
        scrollTo({ top: y, behavior: "instant" });
        await wait(120);
    }
    await document.fonts.ready;
    scrollTo({ top: 0, behavior: "instant" });
    const at = (el, side) => Math.round(el.getBoundingClientRect()[side] + scrollY);
    const parts = [...document.querySelectorAll("[data-section-id]:not([data-section-overlay]):not([data-section-chrome])")];
    const scenes = [...document.querySelectorAll("body *")].filter((el) => getComputedStyle(el).position === "sticky" && el.offsetHeight > innerHeight / 2);
    const ends = parts.map((el) => at(el, "bottom"));
    return {
        height: Math.min(document.documentElement.scrollHeight, ends.findLast((y) => y >= from && y <= to) ?? to),
        starts: [...parts, ...scenes].map((el) => at(el, "top")).sort((a, b) => a - b),
        pinned: scenes.map((el) => at(el.parentElement, "bottom")).map((end) => ({ end, whole: end - innerHeight })),
    };
}

/** Runs in the page: stands at one screen of it, as a shopper who scrolled
 *  there would. What follows them over the page (the header, a row of
 *  categories, a cart bar) stays in its own place or goes. Says which photos
 *  never came and where the page really stands. */
async function standAt(y) {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    scrollTo({ top: y, behavior: "instant" });
    await wait(150);
    for (const el of document.querySelectorAll("body *")) {
        const { position } = getComputedStyle(el);
        const bar = el.offsetHeight > 0 && el.offsetHeight < 200;
        if (position === "sticky" && bar) {
            el.style.setProperty("position", "relative", "important");
            el.style.setProperty("inset", "auto", "important");
        } else if (position === "fixed" && !(bar && y === 0 && el.getBoundingClientRect().top <= 0)) {
            el.style.setProperty("visibility", "hidden", "important");
        }
    }
    // A photo past the edge of a row that slides sideways is not in the picture,
    // nor is one the browser itself has not asked for (cut away by its scene).
    const missing = () =>
        [...document.images].filter((img) => {
            const box = img.getBoundingClientRect();
            return img.currentSrc && !img.complete && box.width > 0 && box.left < innerWidth && box.right > 0 && box.top < innerHeight && box.bottom > 0;
        });
    for (let i = 0; i < 50 && missing().length > 0; i++) await wait(100);
    await wait(450);
    return { stoodAt: scrollY, missing: missing().map((img) => img.currentSrc) };
}

/** Runs in the page: what moves by the clock goes to its end. What the scroll
 *  position sets, a bar that is clear while it lies on its opening, stays:
 *  Playwright's own `animations: "disabled"` takes that away too. */
function settle() {
    for (const animation of document.getAnimations()) {
        if (!(animation.timeline instanceof DocumentTimeline)) continue;
        if (Number.isFinite(animation.effect?.getComputedTiming().endTime)) animation.finish();
        else animation.cancel();
    }
}

/** The colour most of a picture has: the fullest of 512 boxes of colours, its
 *  neighbours counted in (a wall with light and shade on it is several), at
 *  their own average. Never the colour of the shop's words: that is a black
 *  dress before the wall, not the wall. */
async function groundOf(picture, words) {
    const pixels = await picture.resize(70).removeAlpha().raw().toBuffer();
    const boxes = new Map();
    for (let i = 0; i < pixels.length; i += 3) {
        const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
        const at = rgb.map((v) => v >> 5);
        const box = boxes.get(at.join()) ?? { at, sums: [0, 0, 0, 0] };
        boxes.set(at.join(), { at, sums: [1, ...rgb].map((v, n) => box.sums[n] + v) });
    }
    const near = (a, b) => a.every((v, n) => Math.abs(v - b[n]) <= 1);
    const grounds = [...boxes.values()].filter(({ at }) => !near(at, words.map((v) => v >> 5)));
    const around = ({ at }) => grounds.filter((box) => near(box.at, at)).reduce((all, box) => all.map((v, n) => v + box.sums[n]), [0, 0, 0, 0]);
    const [count, ...sums] = grounds.map(around).reduce((most, sum) => (sum[0] > most[0] ? sum : most));
    return `#${sums.map((sum) => Math.round(sum / count).toString(16).padStart(2, "0")).join("")}`;
}

const grounds = existsSync(GROUNDS) ? JSON.parse(readFileSync(GROUNDS, "utf8")) : {};

/** Runs before the page: tells it the hour, and only that. Playwright's own
 *  clock also empties `performance`, by which a store knows that its scripts
 *  are in before it starts its fonts (brand-font-release.ts): every picture
 *  came out in the fallback font. */
function setTheHour(hour) {
    const Real = Date;
    const ahead = hour - Real.now();
    globalThis.Date = class extends Real {
        constructor(...at) {
            super(...(at.length > 0 ? at : [Real.now() + ahead]));
        }
        static now() {
            return Real.now() + ahead;
        }
    };
}

/** The shop's own faces are in: none is still on its way, and at least one came. */
const fontsAreIn = () => document.fonts.status === "loaded" && [...document.fonts].some((face) => face.status === "loaded" && !/Symbols/.test(face.family));

/** Opens the look's preview shop in a window of its own and hands the page to
 *  `take`. Fails when the page or one of its photos did. */
async function visit(browser, port, look, window, take) {
    const context = await browser.newContext({
        locale: "ar-IQ",
        timezoneId: "Asia/Baghdad",
        // Parts show at rest, not halfway through coming in.
        reducedMotion: "reduce",
        // A store of the test stack forbids its pages every outside address,
        // the title fonts' too, and a look without its font still draws.
        bypassCSP: true,
        ...window,
    });
    try {
        await context.addInitScript(setTheHour, MORNING.getTime());
        const page = await context.newPage();
        const problems = new Set();
        page.on("pageerror", (error) => problems.add(error.message));
        page.on("response", (res) => res.status() >= 400 && !res.url().includes("/_vercel/") && problems.add(`${res.status()} ${res.url()}`));
        await page.goto(`http://preview-${look.replaceAll("_", "-")}.localhost:${port}/`, { waitUntil: "load", timeout: 120_000 });
        // The line over a preview shop is not part of the look. It goes, not
        // hides: an opening as tall as the screen leaves room for it while it is there.
        // Only once React has taken the page over: it would miss the line and
        // draw the whole page anew, without the shop's fonts.
        await page.waitForFunction(() => Object.keys(document.querySelector("[data-look-strip]") ?? {}).some((key) => key.startsWith("__reactFiber")));
        await page.locator("[data-look-strip]").evaluate((strip) => strip.remove());
        await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
        await page.waitForFunction(fontsAreIn, undefined, { timeout: 15_000 });
        const taken = await take(page, problems);
        if (problems.size > 0) throw new Error([...problems].join("\n  "));
        return taken;
    } finally {
        await context.close();
    }
}

/** The home page on a phone, as one long picture, and the colour of its words. */
function onPhone(browser, port, look) {
    const window = { viewport: PHONE, deviceScaleFactor: PICTURE_WIDTH / PHONE.width, isMobile: true, hasTouch: true };
    return visit(browser, port, look, window, async (page, problems) => {
        const { height, starts, pinned } = await page.evaluate(walkDown, { step: PHONE.height / 2, from: LONG_FROM, to: LONG_TO });
        // Screen by screen: a part that is pinned, opens or turns while the
        // shopper scrolls only looks like itself where they would see it.
        const screens = [];
        let taken = 0;
        for (let y = 0, next; y < height; y = next) {
            // A pinned scene on its way out would come without its top.
            const leaving = pinned.find(({ end, whole }) => y > whole && y < end - PHONE.height / 3);
            const from = leaving?.whole ?? y;
            next = leaving?.end ?? Math.min(height, starts.findLast((start) => start > y + PHONE.height / 3 && start <= y + PHONE.height) ?? y + PHONE.height);
            const { stoodAt, missing } = await page.evaluate(standAt, from);
            for (const src of missing) problems.add(`never loaded: ${src}`);
            const clip = { x: 0, y: from - stoodAt, width: PHONE.width, height: next - from };
            await page.evaluate(settle);
            screens.push({ input: await page.screenshot({ clip }), left: 0, top: px(taken) });
            taken += clip.height;
        }
        const picture = await sharp({ create: { width: PICTURE_WIDTH, height: px(taken), channels: 3, background: "#fff" } })
            .composite(screens)
            .png({ compressionLevel: 1 })
            .toBuffer();
        const words = await page.evaluate(() => {
            const probe = document.querySelector("[data-store-root]").appendChild(document.createElement("i"));
            probe.style.color = "var(--bk-ink)";
            return getComputedStyle(probe).color.match(/\d+/g).slice(0, 3).map(Number);
        });
        return { picture, words };
    });
}

/** Its first screen on a computer. */
function onComputer(browser, port, look) {
    return visit(browser, port, look, { viewport: COMPUTER, deviceScaleFactor: WIDE_WIDTH / COMPUTER.width }, async (page, problems) => {
        const { missing } = await page.evaluate(standAt, 0);
        for (const src of missing) problems.add(`never loaded: ${src}`);
        await page.evaluate(settle);
        return page.screenshot();
    });
}

/** Saves a picture under `most` bytes, the most look-pictures.test.ts allows:
 *  leather or cloth that fills the screen weighs far more than a flat wall. */
async function save(picture, file, quality, most) {
    const data = await sharp(picture).webp({ quality, effort: 6, smartSubsample: true }).toBuffer();
    if (data.length >= most && quality > 40) return save(picture, file, quality - 6, most);
    writeFileSync(file, data);
}

async function takePictures(browser, port, look) {
    const { picture, words } = await onPhone(browser, port, look);
    const computer = await onComputer(browser, port, look);
    const file = (kind) => join(OUT, `${look}${kind}.webp`);
    const firstScreen = await sharp(picture).extract({ left: 0, top: 0, width: PICTURE_WIDTH, height: px(TOP_HEIGHT) }).png().toBuffer();
    await Promise.all([save(picture, file(""), 72, 260_000), save(firstScreen, file("-top"), 76, 60_000), save(computer, file("-wide"), 72, 80_000)]);
    grounds[look] = await groundOf(sharp(firstScreen), words);
    const sizes = ["-top", "", "-wide"].map((kind) => `${Math.round(statSync(file(kind)).size / 1024)} KB`);
    console.log(`${look}  top, long, wide: ${sizes.join(", ")}`);
}

mkdirSync(OUT, { recursive: true });
const running = process.env.LOOK_PICTURES_PORT;
const store = running ? { port: Number(running), close: () => {} } : await openStore();
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH ?? (existsSync(CLOUD_CHROMIUM) ? CLOUD_CHROMIUM : undefined);
const browser = await chromium.launch({ executablePath });
const failed = [];
try {
    const queue = [...looks];
    await Promise.all(
        Array.from({ length: 3 }, async () => {
            for (let look = queue.shift(); look; look = queue.shift()) {
                await takePictures(browser, store.port, look).catch((error) => {
                    failed.push(look);
                    console.error(`${look}  FAILED\n  ${error.message}`);
                });
            }
        }),
    );
} finally {
    await browser.close();
    store.close();
}
const kept = Object.entries(grounds).filter(([look]) => EVERY_LOOK.includes(look)).sort(([a], [b]) => (a < b ? -1 : 1));
writeFileSync(GROUNDS, `${JSON.stringify(Object.fromEntries(kept), null, 4)}\n`);
if (failed.length > 0) process.exit(1);
