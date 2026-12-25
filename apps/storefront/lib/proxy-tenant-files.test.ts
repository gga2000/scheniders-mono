/**
 * A store on its own domain must reach its own per-tenant documents.
 *
 * The proxy recognises a static asset by the dot in its path and passes it
 * through untouched. Two real routes also carry an extension, and passing
 * those through sent them to the platform root, which has no such route —
 * so `/manifest.webmanifest` returned 404 on a live custom-domain store,
 * verified against production before this was fixed. The route handler was
 * correct the whole time; nothing ever routed to it.
 */

import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";

/** Where the proxy decided to send this request, or null when it passed through. */
function rewriteTargetFor(host: string, pathname: string): string | null {
    const req = new NextRequest(new URL(`https://${host}${pathname}`), {
        headers: { host },
    });
    const res = proxy(req);
    const target = res.headers.get("x-middleware-rewrite");
    return target ? new URL(target).pathname : null;
}

const STORE = "shop.example.com";

describe("per-tenant documents on a store's own domain", () => {
    it.each(["/manifest.webmanifest", "/sitemap.xml"])(
        "routes %s to the tenant's own route",
        (path) => {
            expect(rewriteTargetFor(STORE, path)).toBe(
                `/s/__domain__${STORE}${path}`,
            );
        },
    );

    it("routes a checked piece whose number has a dot in it", () => {
        expect(rewriteTargetFor(STORE, "/check/SN.4471")).toBe(`/s/__domain__${STORE}/check/SN.4471`);
    });

    it("still routes ordinary store pages", () => {
        expect(rewriteTargetFor(STORE, "/products")).toBe(
            `/s/__domain__${STORE}/products`,
        );
    });
});

describe("a file no store has", () => {
    it("answers Meta's /meta.json with an empty 404 instead of the not-found page", async () => {
        const res = proxy(new NextRequest(new URL(`https://${STORE}/meta.json`), { headers: { host: STORE } }));
        expect(res.status).toBe(404);
        expect(await res.text()).toBe("");
    });
});

describe("path-based stores are unaffected", () => {
    it("leaves an already-prefixed document alone", () => {
        // `/s/<tenant>/sitemap.xml` already names its tenant, so there is
        // nothing to rewrite. `getStorefrontBase` falls back to `/s/<tenant>`
        // when the proxy sends no `x-store-base`, which is the right base for
        // path mode — this is how the manifest has always worked there.
        expect(rewriteTargetFor("localhost", "/s/my-store/sitemap.xml")).toBeNull();
        expect(
            rewriteTargetFor("localhost", "/s/my-store/manifest.webmanifest"),
        ).toBeNull();
    });
});

describe("static assets keep passing straight through", () => {
    it.each([
        "/logo.png",
        "/fonts/body.woff2",
        "/favicon.ico",
        "/some.file.with.dots.jpg",
    ])("does not rewrite %s", (path) => {
        // Rewriting these onto /s/<tenant>/ would break every static file a
        // store serves, which is why the dot test exists in the first place.
        expect(rewriteTargetFor(STORE, path)).toBeNull();
    });
});

describe("store files are not visits", () => {
    const answer = (path: string, host = STORE) =>
        proxy(new NextRequest(new URL(`https://${host}${path}`), { headers: { host } }));

    // An answer that sets a cookie is never kept by the CDN.
    it.each(["/sitemap.xml", "/manifest.webmanifest", "/share-picture/abc", "/share-picture/product/p1/abc"])(
        "sets no visitor cookie on %s",
        (path) => {
            expect(answer(path).headers.getSetCookie()).toEqual([]);
            expect(rewriteTargetFor(STORE, path)).toBe(`/s/__domain__${STORE}${path}`);
        },
    );

    it("still sets them on a page", () => {
        expect(answer("/products").headers.getSetCookie().length).toBeGreaterThan(0);
        expect(answer("/s/my-store/products", "localhost").headers.getSetCookie().length).toBeGreaterThan(0);
        expect(answer("/s/my-store/sitemap.xml", "localhost").headers.getSetCookie()).toEqual([]);
    });

    it("keeps the copy on our hosting provider's address out of search results", () => {
        expect(answer("/products", "some-project.vercel.app").headers.get("x-robots-tag")).toBe("noindex");
        expect(answer("/products").headers.get("x-robots-tag")).toBeNull();
    });
});
