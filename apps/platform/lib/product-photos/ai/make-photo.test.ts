// @vitest-environment node
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

const sentry = vi.hoisted(() => ({ captureException: vi.fn(), flush: vi.fn(async () => true) }));
vi.mock("@sentry/nextjs", () => sentry);
vi.mock("@/lib/env", async (original) => {
    const real = await original<typeof import("@/lib/env")>();
    return { ...real, env: { ...real.env, SUPABASE_SERVICE_ROLE_KEY: "service-key" } };
});

import { makePhoto, type PhotoJob } from "./make-photo";
import type { PhotoAi } from "./provider";
import { stepWorked } from "./report";

const HOST = "https://test.supabase.co";
const FOLDER = `${HOST}/storage/v1/object/public/product-images/gallery/22222222-2222-4222-8222-222222222222`;
const ID = "33333333-3333-4333-8333-333333333333";
const NEW_PHOTO = `${FOLDER}/ai-${ID}.jpg`;
const JOB: PhotoJob = {
    id: ID,
    productId: "22222222-2222-4222-8222-222222222222",
    tenantId: "11111111-1111-4111-8111-111111111111",
    sourceUrl: `${FOLDER}/mine.jpg`,
    sideUrl: null,
    background: "studio",
    look: "clean",
    words: null,
    style: null,
    feel: "real",
    fix: null,
};
const MUSE: PhotoAi = { name: "muse", token: "vercel-token" };

/** 300 wide and 200 high as stored, to be shown turned on its side; says where it was taken. */
const PHONE_PHOTO = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#775533" } })
    .withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "33/1 18/1 0/1" } })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
const DRAWN = await sharp(Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#e6dfd1"/><rect x="210" y="120" width="180" height="360" fill="#1f5c8a"/></svg>`,
)).png().toBuffer();

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
type Answer = (body: unknown) => Response | Promise<Response>;

/** Storage, database and AI, as far as one photo needs them. Each call is `calls[what]`, with the body that was sent. */
let world: Record<"read" | "ask" | "save" | "finish" | "tell" | "delete", Answer>;
let calls: { what: keyof typeof world; body: unknown; headers: Headers }[];
let log: MockInstance<typeof console.warn>;
const sentTo = (what: keyof typeof world) => calls.filter((call) => call.what === what).map((call) => call.body);

const ROUTES: Record<string, keyof typeof world> = {
    [`GET ${JOB.sourceUrl}`]: "read",
    [`GET ${FOLDER}/back.jpg`]: "read",
    "POST https://ai-gateway.vercel.sh/v1/images/edits": "ask",
    [`POST ${NEW_PHOTO.replace("/public/", "/")}`]: "save",
    [`POST ${HOST}/rest/v1/rpc/finish_photo_edit`]: "finish",
    [`POST ${HOST}/rest/v1/rpc/tell_photos_ready`]: "tell",
    [`DELETE ${HOST}/storage/v1/object/product-images`]: "delete",
};

beforeEach(() => {
    log = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    calls = [];
    world = {
        read: () => new Response(new Uint8Array(PHONE_PHOTO)),
        ask: () => json({ data: [{ b64_json: DRAWN.toString("base64") }] }),
        save: () => json({ Id: "1", Key: "k" }),
        finish: () => json({ ok: true }),
        tell: () => json(null),
        delete: () => json([]),
    };
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
        const route = `${init?.method ?? "GET"} ${String(input)}`;
        const what = ROUTES[route];
        if (!what) throw new Error(`the test has no ${route}`);
        const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : init?.body;
        calls.push({ what, body, headers: new Headers(init?.headers) });
        return world[what](body);
    });
    sentry.captureException.mockClear();
    for (const step of ["make", "write-down", "delete"] as const) stepWorked(step);
});
afterEach(() => {
    log.mockRestore();
    vi.unstubAllGlobals();
});

const failure = (reason: "refused" | "error") => ({ p_id: ID, p_result: null, p_failure: reason });

describe("makePhoto", () => {
    it("reads the merchant's photo, has it drawn, and saves the finished one beside it", async () => {
        await makePhoto(MUSE, JOB);

        expect(calls.map(({ what }) => what)).toEqual(["read", "ask", "save", "finish", "tell"]);
        expect(calls[0].headers.get("authorization")).toBeNull();
        expect(sentTo("finish")).toEqual([{ p_id: ID, p_result: NEW_PHOTO, p_failure: null }]);
        expect(calls[2].headers.get("content-type")).toBe("image/jpeg");
        expect(calls[2].headers.get("x-upsert")).toBe("false");
        const saved = await sharp(bytesOf(sentTo("save")[0])).metadata();
        expect(saved).toMatchObject({ format: "jpeg", width: saved.height });
        const [r, g, b] = await sharp(bytesOf(sentTo("save")[0])).extract({ left: 2, top: 2, width: 1, height: 1 }).raw().toBuffer();
        expect([r, g, b]).toEqual([0xec, 0xe6, 0xda]);
        expect(sentry.captureException).not.toHaveBeenCalled();
    });

    it("sends the AI an upright photo that no longer says where it was taken, and the colour beside it", async () => {
        expect(await sharp(PHONE_PHOTO).metadata()).toMatchObject({ width: 300, height: 200, orientation: 6, exif: expect.any(Buffer) });
        await makePhoto(MUSE, JOB);
        const { images } = asked();
        expect(images).toHaveLength(2);
        const photo = await sharp(images[0]).metadata();
        expect(photo).toMatchObject({ format: "jpeg", width: 200, height: 300 });
        expect(photo.exif).toBeUndefined();
        const { dominant } = await sharp(images[1]).stats();
        expect(dominant).toMatchObject({ r: expect.closeTo(0xec, -1), g: expect.closeTo(0xe6, -1), b: expect.closeTo(0xda, -1) });

        calls = [];
        await makePhoto(MUSE, { ...JOB, background: "white" });
        expect(asked().images).toHaveLength(1);
    });

    it("sends the second photo for a photo from another side, and leaves a photo in a place as it was drawn", async () => {
        await makePhoto(MUSE, { ...JOB, look: "back", sideUrl: `${FOLDER}/back.jpg` });
        expect(asked().images).toHaveLength(3);
        calls = [];
        await makePhoto(MUSE, { ...JOB, look: "oud", sideUrl: `${FOLDER}/back.jpg` });
        expect(asked().images).toHaveLength(2);
        const [r, g, b] = await sharp(bytesOf(sentTo("save")[0])).extract({ left: 2, top: 2, width: 1, height: 1 }).raw().toBuffer();
        expect([r, g, b]).toEqual([expect.closeTo(0xe6, -1), expect.closeTo(0xdf, -1), expect.closeTo(0xd1, -1)]);
        // A clean photo keeps the merchant's angle: the second one would only confuse it.
        calls = [];
        await makePhoto(MUSE, { ...JOB, sideUrl: `${FOLDER}/back.jpg` });
        expect(asked().images).toHaveLength(2);
        expect(sentTo("finish")).toEqual([{ p_id: ID, p_result: NEW_PHOTO, p_failure: null }]);
    });

    it("sends the photo of every product of an offer", async () => {
        await makePhoto(MUSE, { ...JOB, look: "auto", others: [`${FOLDER}/back.jpg`] });
        expect(asked().images).toHaveLength(2);
        expect(sentTo("finish")).toEqual([{ p_id: ID, p_result: NEW_PHOTO, p_failure: null }]);
    });

    it("writes down a refusal, and reports none: the merchant can shoot another photo", async () => {
        world.ask = () => json({ error: { message: "Blocked", code: "content_policy_violation" } }, 400);
        await makePhoto(MUSE, JOB);
        expect(sentTo("finish")).toEqual([failure("refused")]);
        expect(sentTo("save")).toHaveLength(0);
        expect(log).toHaveBeenCalledTimes(1);
        expect(sentry.captureException).not.toHaveBeenCalled();
    });

    it.each<[string, Partial<typeof world>]>([
        ["the merchant's file is gone", { read: () => new Response("", { status: 404 }) }],
        ["the merchant's file is no picture", { read: () => new Response("<html>") }],
        ["the AI is down", { ask: () => { throw new TypeError("fetch failed"); } }],
        ["the AI answers with something that is no picture", { ask: () => json({ data: [{ b64_json: "bm90IGEgcGljdHVyZQ==" }] }) }],
        ["the new file is not saved", { save: () => json({ statusCode: "413", error: "Payload too large", message: "too large" }, 413) }],
    ])("writes down a failure and reports it: %s", async (_, broken) => {
        Object.assign(world, broken);
        await makePhoto(MUSE, JOB);
        expect(sentTo("finish")).toEqual([failure("error")]);
        expect(sentTo("delete")).toEqual([{ prefixes: [NEW_PHOTO.split("/product-images/")[1]] }]);
        expect(sentry.captureException).toHaveBeenCalledTimes(1);
        expect(sentry.flush).toHaveBeenCalled();
    });

    it("tells Sentry of the same failure once, and the server's log of every photo", async () => {
        world.ask = () => json({ error: { message: "Insufficient funds", type: "insufficient_funds" } }, 402);
        await makePhoto(MUSE, JOB);
        await makePhoto(MUSE, JOB);
        expect(sentry.captureException).toHaveBeenCalledTimes(1);
        expect(log).toHaveBeenCalledTimes(2);
        expect(log).toHaveBeenCalledWith("[product-photos] make failed:", expect.objectContaining({ message: "Muse: HTTP 402 insufficient_funds: Insufficient funds" }), { id: ID, tenantId: JOB.tenantId });
    });

    it("opens no address outside our own bucket, whatever the product says", async () => {
        await makePhoto(MUSE, { ...JOB, sourceUrl: "http://169.254.169.254/latest/meta-data" });
        expect(calls.map(({ what }) => what)).toEqual(["finish", "delete", "tell"]);
        expect(sentTo("finish")).toEqual([failure("error")]);
    });

    it("deletes the file it saved when nobody waits for the photo any more", async () => {
        world.finish = () => json({ ok: false });
        await makePhoto(MUSE, JOB);
        expect(calls.map(({ what }) => what)).toEqual(["read", "ask", "save", "finish", "delete", "tell"]);
    });

    it("keeps the file when the photo was written down and only the answer to that was lost", async () => {
        let first = true;
        world.finish = () => {
            if (!first) return json({ ok: false });
            first = false;
            throw new TypeError("fetch failed");
        };
        await makePhoto(MUSE, JOB);
        expect(sentTo("finish")).toEqual([{ p_id: ID, p_result: NEW_PHOTO, p_failure: null }, failure("error")]);
        expect(sentTo("delete")).toHaveLength(0);
    });

    it("ends quietly when the database is down too: the try gives up by itself", async () => {
        world.finish = () => json({ message: "down" }, 503);
        await expect(makePhoto(MUSE, JOB)).resolves.toBeUndefined();
        expect(sentTo("delete")).toHaveLength(0);
        expect(sentry.captureException).toHaveBeenCalledTimes(2);
    });
});

/** The pictures the AI was sent, in their order. */
function asked(): { images: Buffer[] } {
    const [body] = sentTo("ask") as { images: { image_url: string }[] }[];
    return { images: body.images.map(({ image_url }) => Buffer.from(image_url.split(",")[1], "base64")) };
}

function bytesOf(body: unknown): Buffer {
    if (!Buffer.isBuffer(body)) throw new Error("the file was not sent as bytes");
    return body;
}
