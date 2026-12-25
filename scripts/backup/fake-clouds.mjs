// Stand-ins for Supabase storage and the outside store, for the tests here only.
//   node fake-clouds.mjs <port> <store-folder> [<address of a real storage server> <its key>]
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

const [port, root, realStorage, realKey] = process.argv.slice(2);
const md5 = (bytes) => createHash("md5").update(bytes).digest("hex");
const uploads = {
    "product-images": { "shop/a photo.webp": "first photo", "shop/صورة.webp": "second photo" },
    "wallet-receipts": { "shop/receipt.pdf": "a receipt" },
    vault_backups: { "shop/orders.csv": "must not be copied" },
};
const describe = ([key, text]) => ({ key, metadata: { eTag: `"${md5(text)}"`, size: Buffer.byteLength(text) } });
// Once the test makes this file, the shop has a photo that arrives damaged and one more good photo after it.
const LATER = "a later photo";
const list = (bucket) => {
    const files = Object.entries(uploads[bucket]).map(describe);
    if (bucket !== "product-images" || !existsSync(`${root}-damaged`)) return files;
    return [{ key: "shop/private-name.webp", metadata: { eTag: '"0"', size: 1 } }, ...files, describe(["shop/later.webp", LATER])];
};
const walk = (dir) =>
    existsSync(dir)
        ? readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))
        : [];

// The hosted gateway swaps an sb_secret_ key for the older kind before storage sees it.
async function passOn(request, body, response) {
    const answer = await fetch(`${realStorage}${request.url}`, {
        method: request.method,
        headers: { apikey: realKey, Authorization: `Bearer ${realKey}`, "Content-Type": request.headers["content-type"] ?? "" },
        body: body.length ? body : undefined,
    });
    response.writeHead(answer.status).end(Buffer.from(await answer.arrayBuffer()));
}

createServer((request, response) => {
    const url = new URL(request.url, "http://x");
    const path = decodeURIComponent(url.pathname);
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
        // What the script told the admin app, one line a night.
        if (path === "/rest/v1/rpc/record_cron_run") {
            appendFileSync(`${root}-told`, `${JSON.stringify(JSON.parse(Buffer.concat(chunks).toString()))}\n`);
            return response.writeHead(204).end();
        }
        const storage = path.match(/^\/storage\/v1\/(.*)$/)?.[1];
        if (storage && realStorage) return void passOn(request, Buffer.concat(chunks), response);
        if (storage === "bucket") return response.end(JSON.stringify(Object.keys(uploads).map((id) => ({ id }))));
        if (storage?.startsWith("object/list-v2/")) {
            return response.end(JSON.stringify({ objects: list(storage.slice(15)), hasNext: false }));
        }
        if (storage) {
            const [, bucket, name] = storage.match(/^object\/authenticated\/([^/]+)\/(.*)$/);
            return response.end(uploads[bucket][name] ?? LATER);
        }
        const [, bucket, key] = path.match(/^\/([^/]+)\/?(.*)$/);
        const file = join(root, bucket, key);
        if (request.method === "PUT") {
            const body = Buffer.concat(chunks);
            mkdirSync(dirname(file), { recursive: true });
            writeFileSync(file, body);
            return response.writeHead(200, { ETag: `"${md5(body)}"` }).end();
        }
        if (!key) {
            const prefix = url.searchParams.get("prefix") ?? "";
            const keys = walk(join(root, bucket)).map((f) => relative(join(root, bucket), f)).filter((k) => k.startsWith(prefix));
            const items = keys.map((k) => `<Contents><Key>${encodeURIComponent(k).replaceAll("%2F", "/")}</Key></Contents>`).join("");
            return response.end(`<ListBucketResult><EncodingType>url</EncodingType><KeyCount>${keys.length}</KeyCount><IsTruncated>false</IsTruncated>${items}</ListBucketResult>`);
        }
        if (!existsSync(file)) return response.writeHead(404).end();
        const { size, mtime } = statSync(file);
        response.writeHead(200, { "Content-Length": size, "Last-Modified": mtime.toUTCString(), ETag: `"${md5(readFileSync(file))}"` });
        response.end(request.method === "HEAD" ? undefined : readFileSync(file));
    });
}).listen(Number(port), "127.0.0.1");
