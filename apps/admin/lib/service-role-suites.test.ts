import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/*
 * Build plan base (16 Dec): the Subscriptions list failed for a day (14 Dec)
 * because its function was tried as the database owner, who may read
 * auth.users, and the admin app calls as the service role, which may not.
 * From this date on, every function a migration creates is called in a
 * database behaviour suite (packages/supabase/tests/behaviour) after
 * SET LOCAL ROLE service_role, so CI runs it with the admin app's own
 * rights. Trigger and event trigger functions cannot be called, so they are left out.
 */

const ROOT = path.resolve(__dirname, "../../../packages/supabase");
const MIGRATIONS_DIR = path.join(ROOT, "migrations");
const SUITES_DIR = path.join(ROOT, "tests/behaviour");

/** The first migration this rule reads. */
const CHECKED_FROM = "20261216000000";

/** Called by the merchant app as the signed-in merchant, never by the admin app; tried that way in support-view.test.sql. */
const MERCHANT_APP = new Set(["shield_report_wrong"]);

const SET_ROLE = /set\s+local\s+role\s+service_role/i;

function newFunctions(): { file: string; name: string }[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => /^\d{14}_.*\.sql$/.test(name) && name >= CHECKED_FROM)
    .sort()
    .flatMap((file) => {
      const sql = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8").replace(/--[^\n]*/g, "");
      return [...sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?"?(\w+)"?\s*\(([\s\S]*?)returns\s+(\w+)/gi)]
        .filter((m) => !["trigger", "event_trigger"].includes(m[3]?.toLowerCase() ?? ""))
        .map((m) => ({ file, name: m[1]?.toLowerCase() ?? "" }))
        .filter(({ name }) => !MERCHANT_APP.has(name));
    });
}

/** Each suite's text after its first SET LOCAL ROLE service_role: what runs with the admin app's rights. */
function asServiceRole(): string[] {
  return readdirSync(SUITES_DIR)
    .filter((name) => name.endsWith(".test.sql"))
    .map((name) => readFileSync(path.join(SUITES_DIR, name), "utf8"))
    .flatMap((sql) => {
      const at = sql.search(SET_ROLE);
      return at < 0 ? [] : [sql.slice(at).toLowerCase()];
    });
}

describe("new database functions run as the service role in a suite", () => {
  const suites = asServiceRole();
  const functions = newFunctions();

  it("reads the suites", () => {
    expect(suites.length).toBeGreaterThan(0);
  });

  it.each(functions.map((f) => [f.name, f.file]))("%s (%s)", (name) => {
    expect(
      suites.some((sql) => new RegExp(`\\b${name}\\s*\\(`).test(sql)),
      `${name}: call it after SET LOCAL ROLE service_role in a packages/supabase/tests/behaviour suite`,
    ).toBe(true);
  });
});
