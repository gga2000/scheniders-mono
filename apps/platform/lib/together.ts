import {
    CARRIED_REQUEST_HEADERS,
    MAX_READS,
    mayTravel,
    TOGETHER_PATH,
    togetherLineSchema,
    type TogetherRead,
} from "@/lib/together-protocol";

/**
 * A group leaves once no read has joined it for this long. The reads of a page
 * start in the same render or two, a few milliseconds apart.
 */
export const JOIN_MS = 15;
/** The longest a read waits for others, however many keep coming. */
export const JOIN_LIMIT_MS = 45;

interface Waiting {
    url: string;
    init: RequestInit;
    read: TogetherRead;
    resolve: (response: Response) => void;
    reject: (reason: unknown) => void;
    settled: boolean;
}

interface Group {
    reads: Waiting[];
    openedAt: number;
    timer: ReturnType<typeof setTimeout>;
}

/** The reads still gathering, per signed-in token: one request speaks for one person. */
const gathering = new Map<string, Group>();

/**
 * Database addresses this page asked for with no company, newest last. One
 * that repeats (the once a minute change check) goes direct: the browser keeps
 * the answer to its permission question for an hour, so it costs one request.
 */
const askedAlone = new Set<string>();
const REMEMBERED = 50;

function rememberAlone(url: string): void {
    askedAlone.delete(url);
    askedAlone.add(url);
    if (askedAlone.size <= REMEMBERED) return;
    for (const oldest of askedAlone) {
        askedAlone.delete(oldest);
        return;
    }
}

/** Set when our server would not carry reads (an old deploy, a firewall page): this page then asks directly. */
let refused = false;

/** Statuses a Response may not have a body with. */
const EMPTY_STATUSES = new Set([204, 205, 304]);

function settle(waiting: Waiting, finish: () => void): void {
    if (waiting.settled) return;
    waiting.settled = true;
    finish();
}

const sendAlone = (waiting: Waiting): void => {
    if (waiting.settled) return;
    fetch(waiting.url, waiting.init).then(
        (response) => settle(waiting, () => waiting.resolve(response)),
        (reason: unknown) => settle(waiting, () => waiting.reject(reason)),
    );
};

/** Hands each line of the answer to the read it belongs to, as it arrives. */
async function deliver(body: ReadableStream<Uint8Array>, group: Waiting[]): Promise<void> {
    const reader = body.pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>).getReader();
    let rest = "";
    for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        const lines = (rest + value).split("\n");
        rest = lines.pop() ?? "";
        for (const text of lines) {
            const line = togetherLineSchema.parse(JSON.parse(text));
            const waiting = group[line.i];
            if (!waiting) continue;
            const empty = waiting.read.method === "HEAD" || EMPTY_STATUSES.has(line.status);
            settle(waiting, () => waiting.resolve(new Response(empty ? null : line.body, { status: line.status, headers: line.headers })));
        }
    }
}

/**
 * Whether a read with no company goes straight on. One to our own address
 * always does. One to the database does when it repeats; the first time it is
 * carried, and noted, because a page that asks once saves the question.
 */
function staysDirect({ url, read }: Waiting): boolean {
    if (url === read.path) return true;
    const repeats = askedAlone.has(url);
    rememberAlone(url);
    return repeats;
}

async function sendGroup(authorization: string, all: Waiting[]): Promise<void> {
    const group = all.filter((waiting) => !waiting.settled);
    if (group.length === 0) return;
    if (refused || (group.length === 1 && staysDirect(group[0]))) return group.forEach(sendAlone);

    const controller = new AbortController();
    const cancelWhenNobodyWaits = () => {
        if (group.every((waiting) => waiting.settled)) controller.abort();
    };
    for (const { init } of group) init.signal?.addEventListener("abort", cancelWhenNobodyWaits, { once: true });

    try {
        const response = await fetch(TOGETHER_PATH, {
            method: "POST",
            headers: { Authorization: authorization, "Content-Type": "application/json" },
            body: JSON.stringify({ reads: group.map((waiting) => waiting.read) }),
            cache: "no-store",
            signal: controller.signal,
        });
        if (!response.ok || !response.body) {
            refused = true;
            return group.forEach(sendAlone);
        }
        await deliver(response.body, group);
        throw new TypeError("The answer ended before every read was in it");
    } catch (reason) {
        // The same as a dropped line for each read still waiting; those answered already keep their answer.
        for (const waiting of group) settle(waiting, () => waiting.reject(reason));
    }
}

function join(authorization: string, waiting: Waiting): void {
    const leave = (group: Group) => {
        gathering.delete(authorization);
        void sendGroup(authorization, group.reads);
    };
    const open = gathering.get(authorization);
    if (!open) {
        const group: Group = { reads: [waiting], openedAt: performance.now(), timer: setTimeout(() => leave(group), JOIN_MS) };
        gathering.set(authorization, group);
        return;
    }
    open.reads.push(waiting);
    clearTimeout(open.timer);
    if (open.reads.length >= MAX_READS) return leave(open);
    const left = open.openedAt + JOIN_LIMIT_MS - performance.now();
    open.timer = setTimeout(() => leave(open), Math.max(0, Math.min(JOIN_MS, left)));
}

/**
 * fetch() that sends the reads asked for in the same moment as one request to
 * our own address (app/api/together), under the caller's own token. A read to
 * the database's address costs two requests, because the browser first asks
 * whether it may; ten of them cost twenty, and here they cost one. Writes,
 * uploads and sign-in go out as they always did.
 */
export function togetherFetch(origin: string): (url: string, init: RequestInit) => Promise<Response> {
    return (url, init) => {
        const method = (init.method ?? "GET").toUpperCase();
        const path = url.startsWith(origin) ? url.slice(origin.length) : url;
        const headers = new Headers(init.headers);
        const authorization = headers.get("Authorization");
        const { body } = init;
        const carries = method === "GET" || method === "HEAD" || method === "POST";
        if (refused || !authorization || !carries || !mayTravel(method, path) || (body !== undefined && body !== null && typeof body !== "string")) {
            return fetch(url, init);
        }

        const carried: TogetherRead["headers"] = {};
        for (const name of CARRIED_REQUEST_HEADERS) {
            const value = headers.get(name);
            if (value !== null) carried[name] = value;
        }
        return new Promise<Response>((resolve, reject) => {
            if (init.signal?.aborted) return reject(init.signal.reason);
            const waiting: Waiting = { url, init, resolve, reject, settled: false, read: { method, path, headers: carried, body: body ?? undefined } };
            init.signal?.addEventListener("abort", () => settle(waiting, () => reject(init.signal?.reason)), { once: true });

            join(authorization, waiting);
        });
    };
}
