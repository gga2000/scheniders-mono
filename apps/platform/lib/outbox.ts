import { z } from "zod";
import type { CreateOrderInput, Order } from "@/types/order";

/**
 * Changes still on their way to the server, kept on the device so a closed
 * page or a dead battery does not lose them.
 *
 * A change is kept from the moment it is made until the server answers it or
 * the person is told it failed. While its page is open, that page sends it.
 * When the page is gone, the next one sends it (components/connection/outbox-sender).
 *
 * "Gone" is known from a browser lock each page holds while it keeps changes:
 * the browser drops the lock with the page, however it ended. A browser
 * without locks keeps nothing, because a second page could then send a change
 * the first is still sending.
 *
 * Only changes that are safe to send twice belong here: guarded by the order's
 * version, by an idempotency key or by a client-made id.
 */

/** Start of every key; signing out deletes the keys that begin with it (auth-provider). */
export const OUTBOX_PREFIX = "outbox:";
const PAGE_LOCK_PREFIX = "outbox-page:";
/** An older change is not sent any more: the order has moved on, so staff are told instead. */
export const OUTBOX_KEEP_MS = 3 * 24 * 60 * 60 * 1000;

const isObject = (value: unknown) => typeof value === "object" && value !== null;
const ChangeSchema = z.discriminatedUnion("kind", [
    z.object({
        kind: z.literal("orderStatus"),
        orderId: z.string(),
        status: z.custom<Order["status"]>((value) => typeof value === "string"),
        rejectionReason: z.string().optional(),
        rejectionReasonId: z.string().optional(),
        keepReason: z.boolean().optional(),
        changedByName: z.string().optional(),
        changedByAvatar: z.string().optional(),
        expectedVersion: z.number(),
    }),
    z.object({
        kind: z.literal("orderEdit"),
        orderId: z.string(),
        updates: z.custom<Partial<Order>>(isObject),
        expectedVersion: z.number(),
    }),
    z.object({
        kind: z.literal("orderCreate"),
        order: z.custom<CreateOrderInput & { idempotency_key: string }>(
            (value) => z.looseObject({ idempotency_key: z.string().min(1) }).safeParse(value).success,
        ),
    }),
    z.object({
        kind: z.literal("note"),
        table: z.enum(["customer_notes", "order_notes"]),
        /** The whole row, its client-made id included. */
        row: z.looseObject({ id: z.uuid() }),
    }),
]);
const KeptSchema = z.object({
    id: z.uuid(),
    at: z.number(),
    pageId: z.string(),
    /** What staff call it: the order's number, or the customer's name. */
    label: z.string(),
    change: ChangeSchema,
});

export type OutboxChange = z.infer<typeof ChangeSchema>;
export type KeptChange = z.infer<typeof KeptSchema>;
export interface OutboxOwner {
    tenantId: string;
    userId: string;
}

let owner: OutboxOwner | null = null;
const pageId = globalThis.crypto.randomUUID();
/** The changes this page is sending. */
const mine = new Set<string>();
let releasePageLock: (() => void) | null = null;

/** Whose changes this page keeps; null while nobody may write (signed out, look-only support). */
export function setOutboxOwner(next: OutboxOwner | null): void {
    owner = next;
}

function keyPrefix({ tenantId, userId }: OutboxOwner): string {
    return `${OUTBOX_PREFIX}${tenantId}:${userId}:`;
}

function holdPageLock(): void {
    if (releasePageLock) return;
    const held = new Promise<void>((resolve) => { releasePageLock = resolve; });
    void navigator.locks.request(PAGE_LOCK_PREFIX + pageId, () => held);
}

/**
 * Keep `change` until `release` is called. Returns `release`; when nothing
 * could be kept (blocked or full storage, no locks) the change is still sent
 * by this page as before, it only does not outlive it.
 */
export function keepChange(change: OutboxChange, label: string): () => void {
    if (!owner || !("locks" in navigator)) return () => undefined;
    const id = crypto.randomUUID();
    const key = keyPrefix(owner) + id;
    holdPageLock();
    mine.add(id);
    const release = () => {
        mine.delete(id);
        forgetChange(key);
        // Held only while needed: a held lock keeps the page out of the browser's back/forward cache.
        if (mine.size === 0) {
            releasePageLock?.();
            releasePageLock = null;
        }
    };
    try {
        window.localStorage.setItem(key, JSON.stringify({ id, at: Date.now(), pageId, label, change } satisfies KeptChange));
    } catch (err) {
        console.warn("[outbox] change not kept on the device", err);
        release();
    }
    return release;
}

function forgetChange(key: string): void {
    try {
        window.localStorage.removeItem(key);
    } catch (err) {
        console.warn("[outbox] kept change not removed", err);
    }
}

export interface LeftChange extends KeptChange {
    forget: () => void;
}

/** The owner's changes whose page is gone, oldest first. */
export async function leftChanges(of: OutboxOwner): Promise<LeftChange[]> {
    if (!("locks" in navigator)) return [];
    const { held = [], pending = [] } = await navigator.locks.query();
    const openPages = new Set([...held, ...pending].map((lock) => lock.name));
    const prefix = keyPrefix(of);
    return Object.keys(window.localStorage)
        .filter((key) => key.startsWith(prefix))
        .flatMap((key): LeftChange[] => {
            const kept = readKept(key);
            if (!kept) {
                // Written by a version whose shape this code no longer reads.
                forgetChange(key);
                return [];
            }
            if (kept.pageId === pageId || openPages.has(PAGE_LOCK_PREFIX + kept.pageId)) return [];
            return [{ ...kept, forget: () => forgetChange(key) }];
        })
        .sort((a, b) => a.at - b.at);
}

function readKept(key: string): KeptChange | null {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return null;
    try {
        const parsed = KeptSchema.safeParse(JSON.parse(raw));
        return parsed.success ? parsed.data : null;
    } catch {
        // Not JSON: nothing this code wrote whole.
        return null;
    }
}
