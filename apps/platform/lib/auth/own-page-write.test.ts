import { describe, expect, it } from "vitest";
import { refuseCrossSiteWrite } from "./own-page-write";

const APP = "https://app.usefermi.com/api/auth/password";

function post(headers: Record<string, string>, method = "POST"): Request {
    return new Request(APP, { method, headers });
}

describe("refuseCrossSiteWrite", () => {
    it("lets a write from the app's own page through", () => {
        expect(refuseCrossSiteWrite(post({ origin: "https://app.usefermi.com", "sec-fetch-site": "same-origin" }))).toBeNull();
        // Older browsers: no Origin on a same-origin write, but the fetch says so.
        expect(refuseCrossSiteWrite(post({ "sec-fetch-site": "same-origin" }))).toBeNull();
    });

    it("refuses a write a store page sends (same site, other subdomain)", async () => {
        const refused = refuseCrossSiteWrite(post({ origin: "https://shop1.usefermi.com", "sec-fetch-site": "same-site" }));
        expect(refused?.status).toBe(403);
        expect(await refused?.json()).toMatchObject({ success: false, code: "cross_site" });
    });

    it("refuses a write from another site, a sandboxed frame, or no page at all", () => {
        expect(refuseCrossSiteWrite(post({ origin: "https://evil.example", "sec-fetch-site": "cross-site" }))?.status).toBe(403);
        expect(refuseCrossSiteWrite(post({ origin: "null" }))?.status).toBe(403);
        expect(refuseCrossSiteWrite(post({}))?.status).toBe(403);
        expect(refuseCrossSiteWrite(post({ "sec-fetch-site": "same-site" }))?.status).toBe(403);
    });

    it("trusts Origin over Sec-Fetch-Site", () => {
        expect(refuseCrossSiteWrite(post({ origin: "https://shop1.usefermi.com", "sec-fetch-site": "same-origin" }))?.status).toBe(403);
    });

    it("never stands in the way of a read", () => {
        expect(refuseCrossSiteWrite(post({ origin: "https://evil.example" }, "GET"))).toBeNull();
    });
});
