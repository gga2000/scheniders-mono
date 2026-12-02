import { describe, it, expect } from "vitest";
import { execSync } from "node:child_process";
import path from "node:path";

/**
 * The browser must never pull in lib/env: it names every server setting
 * (keys, secrets, allow-lists), and those names would ship in a chunk
 * (security review round 4, SK-R4-01). Browser code reads lib/env-public.
 */
describe("browser code stays off the server env module", () => {
    it("no component, hook or 'use client' file imports @/lib/env", () => {
        const root = path.resolve(__dirname, "..");
        const files = execSync(`grep -rlE 'from "@/lib/env"' components hooks app lib --include='*.ts' --include='*.tsx' || true`, { cwd: root })
            .toString()
            .split("\n")
            .filter(Boolean);
        const offenders = files.filter((f) => {
            if (f.startsWith("components/") || f.startsWith("hooks/")) return true;
            const src = execSync(`head -c 400 ${JSON.stringify(f)}`, { cwd: root }).toString();
            return /^\s*["']use client["']/m.test(src);
        });
        expect(offenders).toEqual([]);
    });
});
