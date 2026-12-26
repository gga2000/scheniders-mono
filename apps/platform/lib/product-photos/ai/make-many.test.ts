// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { makePhotos } from "./make-many";
import { makePhoto, type PhotoJob } from "./make-photo";
import { finishTry, tellPhotosReady } from "./records";

vi.mock("./make-photo", () => ({ makePhoto: vi.fn() }));
vi.mock("./records", () => ({ finishTry: vi.fn(), tellPhotosReady: vi.fn() }));

const jobs = Array.from({ length: 50 }, (_, i): PhotoJob => ({ id: `try-${i}`, productId: `p-${i}`, tenantId: "shop", sourceUrl: "https://shop.test/a.jpg", sideUrl: null, background: "studio", look: "clean", words: null, style: null, feel: "real", fix: null }));

afterEach(() => vi.clearAllMocks());

describe("photos of a whole shop in one run", () => {
    it("makes each once, eight side by side", async () => {
        let running = 0;
        let most = 0;
        vi.mocked(makePhoto).mockImplementation(async () => {
            running += 1;
            most = Math.max(most, running);
            await Promise.resolve();
            running -= 1;
        });
        await makePhotos({ name: "muse", token: "t" }, jobs);
        expect(vi.mocked(makePhoto).mock.calls.map(([, { id }]) => id).sort()).toEqual(jobs.map(({ id }) => id).sort());
        expect(most).toBe(8);
        expect(finishTry).not.toHaveBeenCalled();
    });

    it("begins none it has no time for, and leaves none hanging", async () => {
        let clock = 0;
        vi.mocked(makePhoto).mockImplementation(async () => void (clock += 10_000));
        await makePhotos({ name: "muse", token: "t" }, jobs, () => clock);
        const made = vi.mocked(makePhoto).mock.calls.length;
        expect(made).toBeLessThan(50);
        expect(vi.mocked(finishTry).mock.calls).toHaveLength(50 - made);
        expect(vi.mocked(finishTry).mock.calls.every(([, end]) => "failure" in end && end.failure === "error")).toBe(true);
        expect(tellPhotosReady).toHaveBeenCalledTimes(50 - made);
    });
});
