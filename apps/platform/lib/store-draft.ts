import { z } from "zod";
import type { StoreConfigV2 } from "@scheniders/shared";
import { dressedAs, lookOf } from "@/lib/store-dress";

/**
 * Canonical JSON for comparing two store configs by meaning, not by shape.
 *
 * Keys are sorted, and empty arrays, empty objects, `null` and `undefined`
 * are dropped: an audience list created and then undone leaves
 * `segments: []` where the live store has no key at all, and that is
 * nothing to publish. Non-empty values compare exactly.
 */
export function canonicalConfigJson(value: unknown): string {
    return JSON.stringify(prune(value) ?? null);
}

function prune(value: unknown): unknown {
    if (value === null || value === undefined) return undefined;
    if (Array.isArray(value)) {
        if (value.length === 0) return undefined;
        // Keep positions: a hole inside a list is still a list entry.
        return value.map((v) => prune(v) ?? null);
    }
    if (typeof value === "object") {
        const out: Record<string, unknown> = {};
        for (const key of Object.keys(value as Record<string, unknown>).sort()) {
            const v = prune((value as Record<string, unknown>)[key]);
            if (v !== undefined) out[key] = v;
        }
        return Object.keys(out).length === 0 ? undefined : out;
    }
    return value;
}

/** Whether two configs would render and behave the same once published. */
export function sameStoreConfig(
    a: StoreConfigV2 | null | undefined,
    b: StoreConfigV2 | null | undefined,
): boolean {
    return canonicalConfigJson(a) === canonicalConfigJson(b);
}

/**
 * Whether a saved draft holds work the live store does not have yet.
 *
 * A draft row can exist and still match the live store (an edit that was
 * autosaved and then undone). That is nothing to publish, so the editor and
 * the hub must not call it "unpublished changes".
 */
export function hasUnpublishedDraft(
    draft: StoreConfigV2 | null | undefined,
    published: StoreConfigV2 | null | undefined,
): boolean {
    if (!draft) return false;
    if (!published) return true;
    return !sameStoreConfig(draft, published);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Deep equality by value. A key set to `undefined` is the same as a missing key. */
function sameValue(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => sameValue(v, b[i]));
    if (isPlainObject(a)) {
        if (!isPlainObject(b)) return false;
        for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
            if (!sameValue(a[key], b[key])) return false;
        }
        return true;
    }
    return false;
}

function mergeValues(base: unknown, mine: unknown, theirs: unknown): unknown {
    if (sameValue(mine, base)) return theirs;
    if (sameValue(theirs, base)) return mine;
    if (sameValue(mine, theirs)) return mine;
    if (isPlainObject(mine) && isPlainObject(theirs)) {
        const from = isPlainObject(base) ? base : {};
        const out: Record<string, unknown> = {};
        for (const key of new Set([...Object.keys(from), ...Object.keys(mine), ...Object.keys(theirs)])) {
            const value = mergeValues(from[key], mine[key], theirs[key]);
            if (value !== undefined) out[key] = value;
        }
        return out;
    }
    // Both sides changed it (or it is a list, which is taken whole): the
    // editor's own edit is the newer word.
    return mine;
}

/**
 * Three-way merge of a store config, for an editor whose copy is behind the
 * saved draft. `base` is what the editor last knew the server held, `mine` is
 * the editor's copy with its unsaved edits, `theirs` is what the server holds
 * now. Whatever the editor did not touch comes from `theirs`; whatever only
 * the editor touched stays; a value both sides changed is the editor's. Lists
 * (sections, pages, locales) are taken whole from the side that changed them.
 *
 * A look put on the store meanwhile (/store/looks) comes whole: an edit made
 * here to the pages or colours was an edit of the look the store left.
 */
export function mergeDraftConfigs(base: StoreConfigV2, mine: StoreConfigV2, theirs: StoreConfigV2): StoreConfigV2 {
    const merged = mergeValues(base, mine, theirs) as StoreConfigV2;
    return lookOf(theirs) === lookOf(base) ? merged : dressedAs(merged, theirs);
}

/**
 * The values that differ between two configs, as the fields to set on `from`
 * to get `to` (a removed key comes with the value `undefined`). Objects are
 * walked, lists and plain values are one field.
 */
export function changedFields(from: unknown, to: unknown, path: string[] = []): SavedDraftField[] {
    if (sameValue(from, to)) return [];
    if (isPlainObject(from) && isPlainObject(to)) {
        const out: SavedDraftField[] = [];
        for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) {
            out.push(...changedFields(from[key], to[key], [...path, key]));
        }
        return out;
    }
    return path.length === 0 ? [] : [{ path, value: to }];
}

/** A draft field saved outside the store editor, by its path in the config. */
export interface SavedDraftField {
    path: string[];
    value: unknown;
}

const savedFieldsMessage = z.object({
    kind: z.literal("draft-fields-saved"),
    fields: z.array(z.object({ path: z.array(z.string()).min(1), value: z.unknown() })).min(1),
});

// Its own channel: the editor's "two editors open" heartbeat on
// `store-editor:` reads any other message as another editor being there.
const draftChannel = (tenantId: string): string => `store-draft:${tenantId}`;

/**
 * Tells every store editor open in this browser, this tab included, that
 * these draft fields were just saved somewhere else (the shop's name and
 * logo, saved from Settings or the setup guide: lib/shop-identity.ts
 * shopIdentitySaved is the one caller), so none of them writes its own older
 * copy over them. Call it once the save has succeeded.
 */
export function announceDraftFieldsSaved(tenantId: string, fields: readonly SavedDraftField[]): void {
    if (typeof BroadcastChannel === "undefined" || fields.length === 0) return;
    const channel = new BroadcastChannel(draftChannel(tenantId));
    channel.postMessage({ kind: "draft-fields-saved", fields });
    channel.close();
}

/** Calls `listener` with each announcement of {@link announceDraftFieldsSaved} until the returned stop is called. */
export function onDraftFieldsSaved(tenantId: string, listener: (fields: SavedDraftField[]) => void): () => void {
    if (typeof BroadcastChannel === "undefined") return () => {};
    const channel = new BroadcastChannel(draftChannel(tenantId));
    channel.onmessage = (event: MessageEvent<unknown>) => {
        const message = savedFieldsMessage.safeParse(event.data);
        if (message.success) listener(message.data.fields.map((f) => ({ path: f.path, value: f.value })));
    };
    return () => channel.close();
}
