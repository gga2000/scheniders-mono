// Opens each locked file and puts it back under its bucket and name, then reads it back.
//   node bring-back-files.mjs <files.json from the database> <folder with the locked files> <opening key file>
//
// The database says which fingerprint a name had that night: a replaced photo is in the folder more than once.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [listFile, folder, openingKey] = process.argv.slice(2);
const { TARGET_SUPABASE_URL, TARGET_KEY } = process.env;
const auth = { apikey: TARGET_KEY, Authorization: `Bearer ${TARGET_KEY}` };
const wanted = JSON.parse(readFileSync(listFile, "utf8"));

async function putBack({ bucket, name, etag, type, cache }) {
    const locked = join(folder, bucket, `${name}@${etag}.age`);
    if (!existsSync(locked)) throw new Error("not in the copy");
    const bytes = execFileSync("age", ["-d", "-i", openingKey, locked], { maxBuffer: 1024 ** 3 });
    const path = [bucket, ...name.split("/")].map(encodeURIComponent).join("/");
    const sent = await fetch(`${TARGET_SUPABASE_URL}/storage/v1/object/${path}`, {
        method: "POST",
        headers: {
            ...auth,
            "x-upsert": "true",
            "Content-Type": type ?? "application/octet-stream",
            ...(cache && { "Cache-Control": cache }),
        },
        body: bytes,
    });
    if (!sent.ok) throw new Error(`storage answered ${sent.status}: ${await sent.text()}`);
    const back = await fetch(`${TARGET_SUPABASE_URL}/storage/v1/object/authenticated/${path}`, { headers: auth });
    if (!back.ok || !Buffer.from(await back.arrayBuffer()).equals(bytes)) throw new Error("reads back different");
}

let failed = 0;
for (const file of wanted) {
    try {
        await putBack(file);
    } catch (error) {
        failed++;
        console.error(`${file.bucket}/${file.name}: ${error.message}`);
    }
}
console.log(`Files: ${wanted.length - failed} of ${wanted.length} are back.`);
process.exitCode = failed ? 1 : 0;
