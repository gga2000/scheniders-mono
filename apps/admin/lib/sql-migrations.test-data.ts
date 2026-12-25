import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/*
 * Tests that hold TypeScript to the database read the SQL as it ships: the
 * newest definition in packages/supabase/migrations (the timestamped files,
 * applied in name order).
 */

const MIGRATIONS_DIR = path.resolve(__dirname, "../../../packages/supabase/migrations");

/**
 * The newest definition of every function in public, by name: header to body
 * end. A migration that changes a function's arguments drops it and uses plain
 * CREATE FUNCTION, so both forms count.
 */
export function newestDefinitions(): Map<string, string> {
  const latest = new Map<string, string>();
  for (const file of readdirSync(MIGRATIONS_DIR).filter((name) => /^\d{14}_.*\.sql$/.test(name)).sort()) {
    const sql = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
    for (const match of sql.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.(\w+)\s*\(/gi)) {
      const tag = /\$[A-Za-z_]*\$/.exec(sql.slice(match.index));
      if (!tag) continue;
      const open = match.index + tag.index + tag[0].length;
      latest.set(match[1].toLowerCase(), sql.slice(match.index, sql.indexOf(tag[0], open)));
    }
  }
  return latest;
}

/** The newest definition of public.<fn>; empty when there is none. */
export const newestDefinition = (fn: string): string => newestDefinitions().get(fn) ?? "";

/**
 * The values the newest `add constraint <name> check (<column> in (...))`
 * allows, in the order written: what the database takes today.
 */
export function newestCheckValues(constraint: string): string[] {
  const check = new RegExp(`add\\s+constraint\\s+${constraint}\\s+check\\s*\\(\\s*\\w+\\s+in\\s*\\(([^)]*)\\)`, "gi");
  let latest: string[] = [];
  for (const file of readdirSync(MIGRATIONS_DIR).filter((name) => /^\d{14}_.*\.sql$/.test(name)).sort()) {
    const sql = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
    for (const match of sql.matchAll(check)) {
      latest = [...match[1].matchAll(/'([^']*)'/g)].map((value) => value[1]);
    }
  }
  return latest;
}
