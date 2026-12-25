// Downloads every file in Supabase storage that the outside copy does not hold
// yet, checks it, and leaves it encrypted in a folder ready to send.
//
//   node new-files.mjs <keys-already-copied.json> <out-folder>
//
// A copied file is named by its fingerprint too, so a photo that is replaced
// under the same name gets a second copy and the first one stays.
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";

const [haveFile, outDir] = process.argv.slice(2);
const { SUPABASE_URL, SUPABASE_BACKUP_KEY, COPY_PUBLIC_KEY } = process.env;
const have = new Set(JSON.parse(readFileSync(haveFile, "utf8")) ?? []);
const headers = { apikey: SUPABASE_BACKUP_KEY, Authorization: `Bearer ${SUPABASE_BACKUP_KEY}` };
// Shop copies made from the database, which is already copied whole.
const SKIP = new Set(["vault_backups"]);
const AT_ONCE = 4;

// The log is public and an unplanned error can quote a file name, so only errors made here are shown in full.
class PlainError extends Error {}
const report = (error) =>
    console.error(error instanceof PlainError ? error.message : `Unplanned error: ${error.name} ${error.cause?.code ?? error.code ?? ""}`);

async function call(path, init) {
    const response = await fetch(`${SUPABASE_URL}/storage/v1/${path}`, {
        ...init,
        headers: { ...headers, ...init?.headers },
        signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) throw new PlainError(`Supabase storage answered ${response.status}`);
    return response;
}

async function listBucket(bucket) {
    const files = [];
    let cursor;
    for (;;) {
        const response = await call(`object/list-v2/${encodeURIComponent(bucket)}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ limit: 1000, with_delimiter: false, prefix: "", cursor }),
        });
        const page = await response.json();
        files.push(...page.objects);
        if (!page.hasNext) return files;
        cursor = page.nextCursor;
    }
}

function encrypt(bytes, target) {
    mkdirSync(dirname(target), { recursive: true });
    return new Promise((resolve, reject) => {
        const age = spawn("age", ["-r", COPY_PUBLIC_KEY, "-o", target], { stdio: ["pipe", "ignore", "ignore"] });
        age.on("error", reject);
        age.on("close", (code) => (code === 0 ? resolve() : reject(new PlainError("Could not encrypt a file"))));
        age.stdin.on("error", reject);
        age.stdin.end(bytes);
    });
}

async function copyFile(bucket, file) {
    const name = file.key ?? file.name;
    const etag = file.metadata.eTag.replaceAll('"', "");
    const key = `${bucket}/${name}@${etag}.age`;
    if (have.has(`files/${key}`)) return false;
    if (key.split("/").includes("..")) throw new PlainError("A file name points outside its folder");
    const path = [bucket, ...name.split("/")].map(encodeURIComponent).join("/");
    const bytes = Buffer.from(await (await call(`object/authenticated/${path}`)).arrayBuffer());
    // A file sent in parts has a fingerprint of another kind ("...-3"): its size is the check.
    const whole = etag.includes("-") || createHash("md5").update(bytes).digest("hex") === etag;
    if (!whole || bytes.length !== file.metadata.size) throw new PlainError("A file arrived damaged");
    const target = join(outDir, key);
    try {
        await encrypt(bytes, target);
    } catch (error) {
        rmSync(target, { force: true }); // a half-written file must not be sent
        throw error;
    }
    return true;
}

async function copyAll() {
    const buckets = (await (await call("bucket")).json()).map((bucket) => bucket.id).filter((id) => !SKIP.has(id));
    const all = [];
    for (const bucket of buckets) for (const file of await listBucket(bucket)) all.push([bucket, file]);

    let next = 0;
    let copied = 0;
    let failed = 0;
    await Promise.all(
        Array.from({ length: AT_ONCE }, async () => {
            while (next < all.length) {
                try {
                    const isNew = await copyFile(...all[next++]);
                    if (isNew) copied++;
                } catch (error) {
                    report(error);
                    failed++;
                }
            }
        }),
    );
    console.log(`Files: ${all.length} in the app, ${copied} new${failed ? `, ${failed} failed` : ""}.`);
    return failed === 0;
}

try {
    if (!(await copyAll())) process.exitCode = 1;
} catch (error) {
    report(error);
    process.exitCode = 1;
}
