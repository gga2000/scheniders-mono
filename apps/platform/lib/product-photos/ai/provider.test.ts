// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "@/lib/env";
import { askForPhoto, photoAi, PhotoRefusedError, type PhotoAi, type PhotoRequest } from "./provider";

const MUSE: PhotoAi = { name: "muse", token: "vercel-token" };
const GOOGLE: PhotoAi = { name: "google", key: "google-key" };
const SHOP = "11111111-1111-4111-8111-111111111111";
const REQUEST: PhotoRequest = {
    prompt: "Image 1 is a photo.\nImage 2 is a colour. Lay image 1 on the colour of image 2.",
    pictures: [{ bytes: Buffer.from("photo"), type: "image/jpeg" }, { bytes: Buffer.from("colour"), type: "image/png" }],
    shop: SHOP,
};
const base64 = (text: string) => Buffer.from(text).toString("base64");

const fetched = vi.fn<typeof fetch>();
const answers = (body: object | string, status = 200) =>
    fetched.mockResolvedValueOnce(new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));
/** The one call that was made. */
const asked = () => {
    expect(fetched).toHaveBeenCalledTimes(1);
    const [url, init] = fetched.mock.calls[0];
    return { url, init, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) };
};

beforeEach(() => {
    fetched.mockReset();
    vi.stubGlobal("fetch", fetched);
});
afterEach(() => vi.unstubAllGlobals());

describe("askForPhoto", () => {
    it("asks Muse through the Vercel gateway, with both pictures in their places and no word of which shop it is for", async () => {
        answers({ created: 1, data: [{ b64_json: base64("drawn") }] });
        expect(await askForPhoto(MUSE, REQUEST)).toEqual(Buffer.from("drawn"));

        const { url, init, headers, body } = asked();
        expect(url).toBe("https://ai-gateway.vercel.sh/v1/images/edits");
        expect(init?.method).toBe("POST");
        expect(init?.signal).toBeInstanceOf(AbortSignal);
        expect(headers.get("authorization")).toBe("Bearer vercel-token");
        expect(body).toMatchObject({
            model: "meta/muse-image-2.0",
            prompt: "@Image1 is a photo.\n@Image2 is a colour. Lay @Image1 on the colour of @Image2.",
            images: [{ image_url: `data:image/jpeg;base64,${base64("photo")}` }, { image_url: `data:image/png;base64,${base64("colour")}` }],
            n: 1,
            user: expect.stringMatching(/^[0-9a-f]{64}$/),
        });
        expect(JSON.stringify(body)).not.toContain(SHOP);
    });

    it("asks Google with the app's own key and takes the finished picture, not a sketch on the way", async () => {
        const picture = (text: string, thought?: boolean) => ({ thought, inlineData: { mimeType: "image/png", data: base64(text) } });
        answers({ candidates: [{ content: { parts: [picture("sketch", true), { text: "Here it is" }, picture("drawn")] }, finishReason: "STOP" }] });
        expect(await askForPhoto(GOOGLE, REQUEST)).toEqual(Buffer.from("drawn"));

        const { url, init, headers, body } = asked();
        expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent");
        expect(init?.signal).toBeInstanceOf(AbortSignal);
        expect(headers.get("x-goog-api-key")).toBe("google-key");
        expect(body.contents[0].parts).toEqual([
            { inlineData: { mimeType: "image/jpeg", data: base64("photo") } },
            { inlineData: { mimeType: "image/png", data: base64("colour") } },
            { text: REQUEST.prompt },
        ]);
        expect(body.generationConfig).toMatchObject({ imageConfig: { aspectRatio: "1:1" } });
        expect(JSON.stringify(body)).not.toContain(SHOP);
    });

    it.each([
        ["Muse by its rules", MUSE, 400, { error: { message: "Blocked by content policy", type: "invalid_request_error", code: "content_policy_violation" } }],
        ["Google on the way in", GOOGLE, 200, { promptFeedback: { blockReason: "PROHIBITED_CONTENT" } }],
        ["Google on the way out", GOOGLE, 200, { candidates: [{ finishReason: "IMAGE_SAFETY" }] }],
    ])("tells a refusal from a failure: %s", async (_, ai, status, body) => {
        answers(body, status);
        await expect(askForPhoto(ai, REQUEST)).rejects.toBeInstanceOf(PhotoRefusedError);
        asked();
    });

    it.each([
        ["Muse without credit", MUSE, 402, { error: { message: "Insufficient funds", type: "insufficient_funds" } }, "Muse: HTTP 402 insufficient_funds: Insufficient funds"],
        ["Muse without a picture", MUSE, 200, { data: [] }, "Muse: HTTP 200 without a picture"],
        ["a gateway's error page", MUSE, 502, "<html>Bad gateway</html>", "Muse: HTTP 502 without a picture"],
        ["Google when asked too often", GOOGLE, 429, { error: { code: 429, message: "Quota exceeded", status: "RESOURCE_EXHAUSTED" } }, "Google: HTTP 429 RESOURCE_EXHAUSTED: Quota exceeded"],
        ["Google drawing nothing", GOOGLE, 200, { candidates: [{ content: { parts: [{ text: "Sorry" }] }, finishReason: "NO_IMAGE" }] }, "Google: no picture (NO_IMAGE)"],
        ["Google's error page", GOOGLE, 503, "upstream connect error", "Google: HTTP 503 without a picture"],
    ])("fails without asking a second time, since every ask is paid: %s", async (_, ai, status, body, message) => {
        answers(body, status);
        const error: unknown = await askForPhoto(ai, REQUEST).catch((reason: unknown) => reason);
        expect(error).toMatchObject({ name: "Error", message });
        asked();
    });
});

describe("photoAi", () => {
    const before = { ...env };
    afterEach(() => void Object.assign(env, before));
    const request = (headers: Record<string, string> = {}) => new Request("http://x/api/products/photo-edits", { headers });

    it("is Google unless Muse is chosen, and nothing without the key", () => {
        Object.assign(env, { AI_PHOTO_PROVIDER: undefined, GEMINI_API_KEY: "google-key", VERCEL_OIDC_TOKEN: "vercel-token" });
        expect(photoAi(request())).toEqual(GOOGLE);
        env.GEMINI_API_KEY = undefined;
        expect(photoAi(request())).toBeNull();
    });

    it("opens Muse with the token Vercel put on this request, before one from the environment", () => {
        Object.assign(env, { AI_PHOTO_PROVIDER: "muse", GEMINI_API_KEY: "google-key", VERCEL_OIDC_TOKEN: "from-env" });
        expect(photoAi(request({ "x-vercel-oidc-token": "vercel-token" }))).toEqual(MUSE);
        expect(photoAi(request())).toEqual({ name: "muse", token: "from-env" });
        env.VERCEL_OIDC_TOKEN = undefined;
        expect(photoAi(request())).toBeNull();
    });
});
