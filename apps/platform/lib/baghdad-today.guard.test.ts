import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

/**
 * The first ten letters of `new Date().toISOString()` are the UTC day, which is
 * still yesterday in Iraq from 00:00 to 03:00. "Today" is baghdadDayKey().
 */
it("nothing in the app takes today's date from UTC", () => {
    const root = join(__dirname, "..");
    const offenders = ["app", "components", "hooks", "lib"]
        .flatMap((dir) => readdirSync(join(root, dir), { recursive: true, encoding: "utf8" }).map((file) => join(dir, file)))
        .filter((file) => /\.tsx?$/.test(file))
        .filter((file) => !file.includes(".test."))
        .filter((file) => /new Date\(\)\.toISOString\(\)\.(slice\(0, ?10\)|split\(["']T["']\)\[0\])/.test(readFileSync(join(root, file), "utf8")));
    expect(offenders).toEqual([]);
});
