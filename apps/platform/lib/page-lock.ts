/**
 * Tells whether another page of this browser is still open, however it ended.
 *
 * A page holds a browser lock while it has something of its own on the device
 * (a change it is sending, an order being edited). The browser drops the lock
 * with the page, so work whose page holds no lock was left behind.
 */

const PAGE_LOCK_PREFIX = "outbox-page:";

/** This page's id, written beside what it keeps. */
export const pageId = globalThis.crypto.randomUUID();

let holders = 0;
let releaseLock: (() => void) | null = null;

export function pageLocksSupported(): boolean {
    return "locks" in navigator;
}

/**
 * Hold this page's lock until the returned function is called. Held only while
 * needed: a held lock keeps the page out of the browser's back/forward cache.
 */
export function holdPageLock(): () => void {
    if (!pageLocksSupported()) return () => undefined;
    holders += 1;
    if (!releaseLock) {
        const held = new Promise<void>((resolve) => { releaseLock = resolve; });
        void navigator.locks.request(PAGE_LOCK_PREFIX + pageId, () => held);
    }
    let holding = true;
    return () => {
        if (!holding) return;
        holding = false;
        holders -= 1;
        if (holders > 0) return;
        releaseLock?.();
        releaseLock = null;
    };
}

/** Says for a page id whether that page, not this one, is open and holds its lock. */
export async function otherOpenPages(): Promise<(id: string) => boolean> {
    if (!pageLocksSupported()) return () => false;
    const { held = [], pending = [] } = await navigator.locks.query();
    const open = new Set([...held, ...pending].map((lock) => lock.name));
    return (id) => id !== pageId && open.has(PAGE_LOCK_PREFIX + id);
}
