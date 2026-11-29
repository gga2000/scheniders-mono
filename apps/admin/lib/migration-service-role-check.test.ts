import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/*
 * Security week (29 Nov), B-03: a session with no JWT has no role, and
 *     coalesce(auth.role(), 'service_role') <> 'service_role'
 * turned that NULL into 'service_role', so such a session passed as our
 * server. Migrations 20261129212151 to 20261129213356
 * (service_role_check_one_form_1_of_10 to _10_of_10) state every
 * such function again with auth.role() IS DISTINCT FROM 'service_role'. A
 * later migration that copies an older body would bring the hole back, so no
 * migration from the first of them on may contain the old form outside a
 * comment.
 */

const MIGRATIONS_DIR = path.resolve(__dirname, "../../../packages/supabase/migrations");

/** The first of the ten migrations that made the strict check the only form. */
const STRICT_FROM = "20261129212151";

/** The old check, however it is spaced or cast: NULL counts as the service role. */
const OLD_FORM =
  /coalesce\s*\(\s*\(?\s*auth\s*\.\s*role\s*\(\s*\)\s*\)?\s*,\s*'service_role'(?:\s*::\s*text)?\s*\)\s*(?:<>|!=|is\s+distinct\s+from)\s*'service_role'/i;

/** A migration's SQL without its line comments, as the other migration checks read it. */
function withoutComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, "");
}

function migrations(): { file: string; sql: string }[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => /^\d{14}_.*\.sql$/.test(name))
    .sort()
    .map((file) => ({ file, sql: withoutComments(readFileSync(path.join(MIGRATIONS_DIR, file), "utf8")) }));
}

describe("service-role check (B-03)", () => {
  const all = migrations();

  it("finds the old form however it is written", () => {
    expect(OLD_FORM.test("IF coalesce(auth.role(), 'service_role') <> 'service_role' THEN")).toBe(true);
    expect(OLD_FORM.test("if COALESCE( auth.role() ,'service_role'::text )!='service_role' then")).toBe(true);
    expect(OLD_FORM.test("IF coalesce((auth.role()), 'service_role') IS DISTINCT FROM 'service_role' THEN")).toBe(true);
    expect(OLD_FORM.test("IF auth.role() IS DISTINCT FROM 'service_role' THEN")).toBe(false);
    expect(OLD_FORM.test(withoutComments("--   coalesce(auth.role(), 'service_role') <> 'service_role'\nSELECT 1;"))).toBe(false);
  });

  it("reads the migrations that had the old form", () => {
    expect(all.filter(({ file, sql }) => file < STRICT_FROM && OLD_FORM.test(sql)).length).toBeGreaterThan(0);
    expect(all.some(({ file }) => file.startsWith(`${STRICT_FROM}_`))).toBe(true);
  });

  it("has no migration from 20261129212151 on with the old form", () => {
    expect(all.filter(({ file, sql }) => file >= STRICT_FROM && OLD_FORM.test(sql)).map(({ file }) => file)).toEqual([]);
  });
});
