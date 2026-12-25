// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UnreadablePhotoError } from "@/lib/product-photos/shrink";
import { LOGO_LONGEST_SIDE, LOGO_MAX_BYTES, logoProblem, shrinkLogo } from "./tenant-asset-upload";

const MB = 1024 * 1024;
const bigFile = (name: string, type: string): File => new File([new Uint8Array(3 * MB)], name, { type });

/** What the canvas was asked for: its size, and the picture type and quality it was asked to write. */
let drawn: { width: number; height: number; type?: string; quality?: unknown };
/** The type the browser writes; it can differ from the one asked for (no WebP: PNG). */
let writes: (asked: string) => string;
let bitmap: { width: number; height: number; close: ReturnType<typeof vi.fn> };

beforeEach(() => {
    drawn = { width: 0, height: 0 };
    writes = (asked) => asked;
    bitmap = { width: 4000, height: 3000, close: vi.fn() };
    vi.stubGlobal(
        "createImageBitmap",
        vi.fn(async () => bitmap),
    );
    const pen = { drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
        drawn.width = this.width;
        drawn.height = this.height;
        return pen;
    } as unknown as HTMLCanvasElement["getContext"]);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done: BlobCallback, type?: string, quality?: unknown) => {
        drawn.type = type;
        drawn.quality = quality;
        done(new Blob([new Uint8Array(300 * 1024)], { type: writes(type ?? "image/png") }));
    });
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("shrinkLogo: a big logo is made smaller in the browser, not turned away (audit, 25 Dec)", () => {
    it("leaves a logo within the limit as it is", async () => {
        const small = new File(["x"], "logo.png", { type: "image/png" });
        expect(await shrinkLogo(small)).toBe(small);
        expect(createImageBitmap).not.toHaveBeenCalled();
    });

    it("makes a big picture's longest side 1024, keeps its transparency as WebP, and is well within the limit", async () => {
        const logo = await shrinkLogo(bigFile("sign.png", "image/png"));
        expect(Math.max(drawn.width, drawn.height)).toBe(LOGO_LONGEST_SIDE);
        expect(drawn).toMatchObject({ width: 1024, height: 768, type: "image/webp" });
        expect(logo.type).toBe("image/webp");
        expect(logo.name).toBe("sign.webp");
        expect(logoProblem(logo)).toBeNull();
        expect(logo.size).toBeLessThan(LOGO_MAX_BYTES);
        expect(createImageBitmap).toHaveBeenCalledWith(expect.any(File), { imageOrientation: "from-image" });
        expect(bitmap.close).toHaveBeenCalled();
    });

    it("keeps a photo a JPEG", async () => {
        const logo = await shrinkLogo(bigFile("shop-sign.jpeg", "image/jpeg"));
        expect(drawn.type).toBe("image/jpeg");
        expect(logo.name).toBe("shop-sign.jpg");
        expect(logo.type).toBe("image/jpeg");
    });

    it("never makes a big picture bigger: one already small enough on the screen is only written again", async () => {
        bitmap = { width: 800, height: 600, close: vi.fn() };
        await shrinkLogo(bigFile("flat.png", "image/png"));
        expect(drawn).toMatchObject({ width: 800, height: 600 });
    });

    it("names the file after what the browser wrote, when it can't write WebP", async () => {
        writes = () => "image/png";
        const logo = await shrinkLogo(bigFile("sign.webp", "image/webp"));
        expect(logo.name).toBe("sign.png");
        expect(logo.type).toBe("image/png");
    });

    it("says so when the browser can't open the file as a picture", async () => {
        vi.stubGlobal(
            "createImageBitmap",
            vi.fn(async () => {
                throw new DOMException("bad image", "InvalidStateError");
            }),
        );
        await expect(shrinkLogo(bigFile("broken.png", "image/png"))).rejects.toBeInstanceOf(UnreadablePhotoError);
    });
});
