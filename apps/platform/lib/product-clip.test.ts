import { describe, expect, it, vi } from "vitest";
import { clipSize } from "./product-clip";

vi.mock("@/lib/upload-file", () => ({ uploadFile: vi.fn() }));

describe("clipSize", () => {
    it("shrinks a phone video to a short side of 540, in even numbers the encoder takes", () => {
        expect(clipSize(1080, 1920)).toEqual({ width: 540, height: 960 });
        expect(clipSize(3840, 2160)).toEqual({ width: 960, height: 540 });
    });

    it("never makes a small video larger", () => {
        expect(clipSize(480, 480)).toEqual({ width: 480, height: 480 });
        expect(clipSize(321, 641)).toEqual({ width: 322, height: 642 });
    });
});
