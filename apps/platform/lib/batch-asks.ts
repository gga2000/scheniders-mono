/**
 * Many cards each ask for their own piece of data; this sends one request for
 * all of them. The first ask goes out almost at once (after the few
 * milliseconds a screen of cards takes to mount). While asks keep coming, as
 * when the list is scrolled, they gather, so there is at most one request
 * every GATHER_MS however many cards pass by.
 */

/** Long enough for the cards of one screen to mount and ask. */
const MOUNT_MS = 30;
/** The shortest time between two requests, and so the longest an ask can wait. */
const GATHER_MS = 400;

type Waiter<T> = { resolve: (value: T) => void; reject: (err: unknown) => void };

export interface BatchedAsk<T> {
    /** The most keys one request may carry. */
    max: number;
    /** One request for `keys`. A key missing from the answer resolves to `missing`. */
    load: (keys: string[], scope: string) => Promise<ReadonlyMap<string, T>>;
    missing: T;
}

/** `scope` is what one request may not mix: the open shop, or the sign-in it is sent with. */
export function createBatchedAsk<T>({ max, load, missing }: BatchedAsk<T>): (key: string, scope: string) => Promise<T> {
    let queue = new Map<string, Waiter<T>[]>();
    let queueScope = "";
    let timer: ReturnType<typeof setTimeout> | null = null;
    let sentAt = -Infinity;

    async function send(keys: string[], scope: string, waiting: ReadonlyMap<string, Waiter<T>[]>) {
        try {
            const found = await load(keys, scope);
            for (const key of keys) {
                const value = found.get(key) ?? missing;
                for (const w of waiting.get(key) ?? []) w.resolve(value);
            }
        } catch (err) {
            for (const key of keys) for (const w of waiting.get(key) ?? []) w.reject(err);
        }
    }

    function flush() {
        if (timer) clearTimeout(timer);
        timer = null;
        if (queue.size === 0) return;
        const waiting = queue;
        queue = new Map();
        sentAt = performance.now();
        const keys = [...waiting.keys()];
        for (let i = 0; i < keys.length; i += max) void send(keys.slice(i, i + max), queueScope, waiting);
    }

    return (key, scope) =>
        new Promise<T>((resolve, reject) => {
            // A shop switch or a new sign-in mid-batch: send what was asked under the old one first.
            if (scope !== queueScope) flush();
            queueScope = scope;
            const waiters = queue.get(key);
            if (waiters) waiters.push({ resolve, reject });
            else queue.set(key, [{ resolve, reject }]);
            timer ??= setTimeout(flush, Math.max(MOUNT_MS, sentAt + GATHER_MS - performance.now()));
        });
}
