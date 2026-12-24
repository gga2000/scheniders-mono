import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const H = vi.hoisted(() => ({ upload: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: { storage: { from: () => ({ upload: H.upload }) } } }));

import { uploadFile } from "./upload-file";

const NO_ANSWER = { error: { message: "Failed to fetch" } };
const TAKEN = { error: { message: "The resource already exists", statusCode: "409" } };
const file = new Blob(["x"]);

async function send(): Promise<PromiseSettledResult<void>> {
    const settled = Promise.allSettled([uploadFile("product-images", "a/1.png", file)]);
    await vi.runAllTimersAsync();
    return (await settled)[0];
}

beforeEach(() => {
    vi.useFakeTimers();
    H.upload.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("uploading a file on a weak line", () => {
    it("sends it again to the same path until it is answered", async () => {
        H.upload.mockResolvedValueOnce(NO_ANSWER).mockResolvedValueOnce(NO_ANSWER).mockResolvedValue({ error: null });
        expect((await send()).status).toBe("fulfilled");
        expect(H.upload.mock.calls.map(([path]) => path)).toEqual(["a/1.png", "a/1.png", "a/1.png"]);
    });

    it("takes its own landed file as uploaded", async () => {
        H.upload.mockResolvedValueOnce(NO_ANSWER).mockResolvedValue(TAKEN);
        expect((await send()).status).toBe("fulfilled");
    });

    it("takes it as uploaded too when the browser itself had resent it", async () => {
        H.upload.mockResolvedValue(TAKEN);
        expect((await send()).status).toBe("fulfilled");
        expect(H.upload).toHaveBeenCalledTimes(1);
    });

    it("throws a refusal at once", async () => {
        H.upload.mockResolvedValue({ error: { message: "The object exceeded the maximum allowed size", statusCode: "413" } });
        expect((await send()).status).toBe("rejected");
        expect(H.upload).toHaveBeenCalledTimes(1);
    });

    it("stops when the line is too slow for the file, instead of sending it five times", async () => {
        H.upload.mockImplementation(async () => {
            await new Promise((resolve) => setTimeout(resolve, 180_000));
            return { error: { message: "Supabase request timed out after 180s" } };
        });
        expect((await send()).status).toBe("rejected");
        expect(H.upload).toHaveBeenCalledTimes(2);
    });
});
