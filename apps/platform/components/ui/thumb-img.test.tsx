// @vitest-environment jsdom
// Small pictures ask for the size they are shown at, not the upload.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import fs from "node:fs";
import path from "node:path";
import { isOptimizableImage } from "@scheniders/ui/optimizable-image";
import { ThumbImg } from "@scheniders/ui/thumb-img";

const UPLOAD = "https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/product-images/products/a.webp";
const picture = () => screen.getByAltText("photo") as HTMLImageElement;

afterEach(cleanup);

describe("ThumbImg", () => {
    it("asks the optimizer for a small copy of an upload", () => {
        render(<ThumbImg src={UPLOAD} size={48} alt="photo" className="h-12 w-12" />);
        const src = new URL(picture().src, "http://app.test");
        expect(src.pathname).toBe("/_next/image");
        expect(src.searchParams.get("url")).toBe(UPLOAD);
        expect(Number(src.searchParams.get("w"))).toBeLessThanOrEqual(256);
        expect(picture().className).toBe("h-12 w-12");
    });

    it("shows a picture on another host, or a local preview, as it is", () => {
        for (const src of ["https://elsewhere.example/a.jpg", UPLOAD.replace("sduvpgqwhxragxtxztur", "another"), "blob:http://app.test/1"]) {
            render(<ThumbImg src={src} size={48} alt="photo" />);
            expect(picture().getAttribute("src")).toBe(src);
            expect(picture().getAttribute("srcset")).toBeNull();
            cleanup();
        }
    });

    it("falls back to the upload, and reports an error only when that fails too", () => {
        const onError = vi.fn();
        render(<ThumbImg src={UPLOAD} size={48} alt="photo" onError={onError} />);
        fireEvent.error(picture());
        expect(picture().getAttribute("src")).toBe(UPLOAD);
        expect(onError).not.toHaveBeenCalled();
        fireEvent.error(picture());
        expect(onError).toHaveBeenCalledTimes(1);
    });

    // A host the component calls resizable that Next refuses shows a broken picture first.
    it.each(["platform", "admin"])("agrees with the hosts %s may resize", (app) => {
        const config = fs.readFileSync(path.resolve(__dirname, `../../../${app}/next.config.ts`), "utf8");
        const block = /remotePatterns:\s*\[([\s\S]*?)\n\s*\],/.exec(config)?.[1] ?? "";
        const hosts = [...block.matchAll(/hostname:\s*"([^"]+)"/g)].map(([, host]) => host);
        expect(hosts).toHaveLength(2);
        for (const host of hosts) expect(isOptimizableImage(`https://${host}/storage/v1/object/public/a.jpg`), host).toBe(true);
    });
});
