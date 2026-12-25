// Prints the newest definition of each named public function, as the
// migrations in packages/supabase/migrations leave it, so a behaviour test
// runs against the code that ships rather than a frozen copy.
//
//   node latest-functions.mjs run_payroll void_payroll > /tmp/fns.sql
//
// Migrations apply in file-name order (timestamp prefix); the last
// CREATE [OR REPLACE] FUNCTION public.<name>( wins. A name that no migration
// defines is an error, so a rename cannot silently leave a test empty.
// A later migration that patches the live text in place (pg_get_functiondef and
// EXECUTE) is an error too: its result is not in any file, so the suite would
// test the text from before the patch. Write the function out in full instead.
// It comes out as CREATE OR REPLACE: a migration that changed the arguments
// drops the old signature and uses plain CREATE, and a suite that loads that
// migration whole (for its grants) already holds the function.
import { readdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const MIGRATIONS = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "migrations");

/** Every function definition in `sql` named `name`, as complete statements. */
export function definitionsOf(sql, name) {
    const out = [];
    const head = new RegExp(`CREATE\\s+(?:OR\\s+REPLACE\\s+)?FUNCTION\\s+(?:public\\.)?"?${name}"?\\s*\\(`, "gi");
    for (let m = head.exec(sql); m; m = head.exec(sql)) {
        // The body is the first dollar-quoted string after the header.
        const open = /\$([A-Za-z_]*)\$/g;
        open.lastIndex = m.index;
        const tag = open.exec(sql);
        if (!tag) throw new Error(`${name}: no dollar-quoted body`);
        const close = sql.indexOf(tag[0], tag.index + tag[0].length);
        if (close < 0) throw new Error(`${name}: unterminated body`);
        const end = sql.indexOf(";", close + tag[0].length);
        out.push(sql.slice(m.index, end + 1));
    }
    return out;
}

/** Whether `sql` rewrites the live text of public.`name` without writing it out. */
export function patchesInPlace(sql, name) {
    const code = sql.replace(/--[^\n]*/g, "");
    return /pg_get_functiondef/i.test(code) && new RegExp(`'public\\.${name}\\s*\\((?!_|p_)[^']*\\)'`, "i").test(code);
}

export function latestDefinition(name, dir = MIGRATIONS) {
    let latest = null;
    let patchedBy = null;
    for (const file of readdirSync(dir).filter((f) => /^\d{14}_.*\.sql$/.test(f)).sort()) {
        const text = readFileSync(join(dir, file), "utf8");
        const found = definitionsOf(text, name);
        if (found.length) {
            latest = { file, sql: found[found.length - 1] };
            patchedBy = null;
        } else if (patchesInPlace(text, name)) patchedBy = file;
    }
    if (!latest) throw new Error(`no migration defines public.${name}`);
    if (patchedBy) throw new Error(`public.${name} is written out in ${latest.file} and patched in place by ${patchedBy}: write it out in full in a new migration`);
    return latest;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    for (const name of process.argv.slice(2)) {
        const { file, sql } = latestDefinition(name);
        const replacing = sql.replace(/^CREATE\s+FUNCTION/i, "CREATE OR REPLACE FUNCTION");
        process.stdout.write(`-- public.${name} from ${file}\n${replacing}\n\n`);
    }
}
