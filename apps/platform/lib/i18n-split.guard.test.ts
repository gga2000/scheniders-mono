import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n-en";
import { ar } from "@/lib/i18n-ar";

/*
 * Each dictionary is ~400 kB. The app ships only Arabic and loads English when
 * someone picks it (language-provider.tsx), so:
 * - Arabic must carry every key English has (there is no English fallback
 *   any more), plural forms aside: Arabic falls back to its own base key.
 * - Nothing but tests, lib/i18n.ts and the server code named below may import
 *   `translations`, which holds both dictionaries and would put English back in
 *   every page.
 * - A split file holds one language: Arabic in `i18n-x.ts`, English in
 *   `i18n-x.en.ts`. One file with both does not work: the English dictionary
 *   uses its half, so the bundler keeps it for every page (it did: 3,800
 *   English texts, 56 KB zipped, went to every Arabic user).
 * - Browser code takes Arabic texts from lib/page-texts.ts, which a production
 *   build cuts down to the page's own. Importing lib/i18n-ar.ts itself brings
 *   back the texts of every page (216 KB zipped).
 */
/** Server code, and the file a production build replaces. */
const WHOLE_ARABIC = new Set([
    // Server only: words the page's first text for /api/boot.
    path.join("lib", "boot", "first-page.ts"),"app/api/telegram/webhook/route.ts", "lib/page-texts.ts"]);
/** Server code that needs a name in both languages. server-client-boundary.guard.test.ts fails if browser code reaches one. */
const BOTH_ON_THE_SERVER = new Set(["lib/helper/topics.ts"]);
const PLURAL = /\.(zero|one|two|few|many)$/;

describe("dictionary split", () => {
    it("Arabic has every English key", () => {
        const missing = Object.keys(en).filter((k) => !PLURAL.test(k) && !(k in ar));
        expect(missing).toEqual([]);
    });

    it.each(["ar", "en"] as const)("i18n-%s.ts takes its texts only from files of its own language", (locale) => {
        const src = readFileSync(path.join(__dirname, `i18n-${locale}.ts`), "utf8");
        const files = [...src.matchAll(/from "@\/lib\/(i18n-[^"]+)"/g)].map((m) => m[1]);
        expect(files.length).toBeGreaterThan(20);
        const wrong = files.filter((file) => {
            const text = readFileSync(path.join(__dirname, `${file}.ts`), "utf8");
            const both = /export const en\b/.test(text) && /export const ar\b/.test(text);
            return both || file.endsWith(".en") !== (locale === "en");
        });
        expect(wrong).toEqual([]);
    });

    it("no app module imports both dictionaries", () => {
        const root = path.resolve(__dirname, "..");
        const offenders: string[] = [];
        const walk = (dir: string) => {
            for (const name of readdirSync(dir)) {
                if (name === "node_modules" || name.startsWith(".") || name === "e2e") continue;
                const full = path.join(dir, name);
                if (statSync(full).isDirectory()) { walk(full); continue; }
                if (!/\.(ts|tsx)$/.test(name) || /\.test\.(ts|tsx)$/.test(name)) continue;
                const rel = path.relative(root, full);
                if (rel === path.join("lib", "i18n.ts") || rel === path.join("lib", "i18n-en.ts")) continue;
                const src = readFileSync(full, "utf8");
                if (/import\s*\{[^}]*\btranslations\b[^}]*\}\s*from\s*["']@\/lib\/i18n["']/.test(src) && !BOTH_ON_THE_SERVER.has(rel)) offenders.push(rel);
                if (/from\s*["']@\/lib\/i18n-ar["']/.test(src) && !WHOLE_ARABIC.has(rel)) offenders.push(rel);
                if (/from\s*["']@\/lib\/i18n-(?:en|[a-z-]+\.en)["']/.test(src)) offenders.push(rel);
            }
        };
        for (const dir of ["app", "components", "hooks", "lib"]) walk(path.join(root, dir));
        expect(offenders).toEqual([]);
    });
});
