import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * A route that signs the caller in from the session cookie and changes
 * something must refuse writes from other pages (lib/auth/own-page-write.ts).
 * Stores live on the same site as the app, so the browser sends the app's
 * cookie with a request any store page makes: on 29 Nov 2026 the new
 * password route took one and set the visitor's password to whatever a
 * store's script sent. A static test catches the next such route when it is
 * written, not when someone abuses it.
 */

const API_DIR = join(__dirname, "..", "..", "app", "api");
const WRITES = /export\s+(?:const|async\s+function)\s+(POST|PUT|PATCH|DELETE)\b/;
/** The cookie session: the plain server client, the helper that reads its Google account, or next/headers cookies. */
const COOKIE_SESSION = /createSupabaseServerClient\(|readGoogleOwner\(|from\s+["']next\/headers["']/;

function routeFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return routeFiles(path);
        return name === "route.ts" ? [path] : [];
    });
}

describe("cookie-session writes refuse other pages", () => {
    const routes = routeFiles(API_DIR).map((path) => ({ path, source: readFileSync(path, "utf8") }));
    const cookieWrites = routes.filter(({ source }) => WRITES.test(source) && COOKIE_SESSION.test(source));

    it("finds the cookie-session write routes (the scan itself works)", () => {
        expect(cookieWrites.length).toBeGreaterThanOrEqual(8);
    });

    it.each(cookieWrites.map(({ path, source }) => [relative(API_DIR, path), source]))(
        "%s calls refuseCrossSiteWrite",
        (_path, source) => {
            expect(source).toMatch(/refuseCrossSiteWrite\(request\)/);
        },
    );
});
