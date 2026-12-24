import { describe, expect, it } from "vitest";
import { parseProductClip, productClipUrl } from "./product-clip";

const TENANT = "11111111-1111-4111-8111-111111111111";
const path = `${TENANT}/22222222-2222-4222-8222-222222222222.mp4`;

describe("parseProductClip", () => {
    it("reads a stored clip", () => {
        expect(parseProductClip({ path, seconds: 6.4, sound: true })).toEqual({ path, seconds: 6.4, sound: true });
    });

    it.each([
        ["nothing", null],
        ["a link to another place", { path: "https://evil.example/x.mp4", seconds: 6, sound: true }],
        ["a path that climbs out of the folder", { path: `${TENANT}/../x.mp4`, seconds: 6, sound: true }],
        ["another kind of file", { path: path.replace("mp4", "html"), seconds: 6, sound: true }],
        ["a film", { path, seconds: 90, sound: true }],
    ])("treats %s as no clip", (_, value) => {
        expect(parseProductClip(value)).toBeNull();
    });
});

it("links to the public file", () => {
    expect(productClipUrl("https://x.supabase.co", path)).toBe(`https://x.supabase.co/storage/v1/object/public/product-clips/${path}`);
});
