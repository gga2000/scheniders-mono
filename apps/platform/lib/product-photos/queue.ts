import { createStore, del, entries, set, type UseStore } from "idb-keyval";
import { isConnectionFailure, subscribeConnection } from "@/lib/connection";
import { PhotoEditRefused } from "./edit-calls";
import type { PhotoBackground, PhotoEditRefusal } from "./edits";
import { photosWaitingKey, type PhotoScope } from "./waiting-key";

/**
 * Photos on their way to the store. Each one is kept on the phone from the
 * moment it is taken until the store has it, so a dead line, a closed tab or
 * an empty battery loses nothing: the rest goes the next time Fermi opens.
 *
 * One photo goes at a time, oldest first, so a product's first photo becomes
 * its main one and the others follow in the order they were taken. Asking for
 * a professional photo comes after all of them, so it holds up no upload.
 */

/** A professional photo to be made of this one, once it is on its product. */
export interface ProWish {
    background: PhotoBackground;
    /** The photo is on its product and its file off the phone: only the asking is left. */
    landed?: true;
    /** Why none is made. It waits here until the person has read it. */
    refused?: PhotoEditRefusal | "error";
}

export interface WaitingPhoto {
    /** Also its file name and its row id in the store: sent twice, it lands once. */
    id: string;
    userId: string;
    tenantId: string;
    productId: string;
    blob: Blob;
    takenAt: number;
    /** Still on the camera screen, where it can be taken back; nothing sends it yet. */
    held: boolean;
    /** The store refused it. It waits for the person: try again, or drop it. */
    refused: boolean;
    pro?: ProWish;
}

/** What the store does for a photo. Either may be asked twice for the same one: the answer to the first may be lost. */
export interface PhotoWork {
    /** Put it on its product. */
    send: (photo: WaitingPhoto) => Promise<void>;
    /** Have a professional one made of it. */
    improve: (photo: WaitingPhoto, wish: ProWish) => Promise<void>;
}

export interface PhotoStorage {
    all: () => Promise<WaitingPhoto[]>;
    put: (photo: WaitingPhoto) => Promise<void>;
    remove: (id: string) => Promise<void>;
}

/** The longest a photo that got no answer waits before the next try. */
export const TRY_AGAIN_MS = 30_000;

let store: UseStore | null = null;
const onThisPhone: PhotoStorage = {
    all: async () => {
        store ??= createStore("fermi-product-photos", "waiting");
        return (await entries<string, WaitingPhoto>(store)).map(([, photo]) => photo);
    },
    put: (photo) => {
        store ??= createStore("fermi-product-photos", "waiting");
        return set(photo.id, photo, store);
    },
    remove: (id) => {
        store ??= createStore("fermi-product-photos", "waiting");
        return del(id, store);
    },
};

/** Two open tabs read the same photos: only one of them sends. */
function oneTabAtATime(run: () => Promise<void>): Promise<void> {
    if (typeof navigator === "undefined" || !navigator.locks) return run();
    return navigator.locks.request("fermi-product-photos", { ifAvailable: true }, (lock) => (lock ? run() : undefined)).then(() => undefined);
}

const NONE: readonly WaitingPhoto[] = [];
const NO_FILE = new Blob();

export class PhotoQueue {
    private photos: readonly WaitingPhoto[] = NONE;
    private scope: PhotoScope | null = null;
    private sending = false;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private readonly listeners = new Set<() => void>();
    private readonly sentListeners = new Set<(photo: WaitingPhoto) => void>();
    private readonly askedListeners = new Set<(photo: WaitingPhoto) => void>();

    constructor(
        private readonly work: PhotoWork,
        private readonly storage: PhotoStorage = onThisPhone,
        private readonly alone: (run: () => Promise<void>) => Promise<void> = oneTabAtATime,
    ) {}

    /** The photos of the signed-in person in the open shop, oldest first. */
    snapshot = (): readonly WaitingPhoto[] => this.photos;

    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    /** The photo is on its product. */
    onSent = (listener: (photo: WaitingPhoto) => void): (() => void) => {
        this.sentListeners.add(listener);
        return () => this.sentListeners.delete(listener);
    };

    /** A professional one of it is being made. */
    onAsked = (listener: (photo: WaitingPhoto) => void): (() => void) => {
        this.askedListeners.add(listener);
        return () => this.askedListeners.delete(listener);
    };

    /**
     * Take up what an earlier visit left behind. A photo still held then was
     * taken and never taken back, so it goes too.
     */
    async open(scope: PhotoScope): Promise<void> {
        if (this.scope?.userId === scope.userId && this.scope.tenantId === scope.tenantId) return;
        this.scope = scope;
        this.photos = NONE;
        this.tell();
        const left = (await this.storage.all()).filter((p) => p.userId === scope.userId && p.tenantId === scope.tenantId);
        if (this.scope !== scope) return;
        const known = new Set(this.photos.map((p) => p.id));
        const taken = left.filter((p) => !known.has(p.id)).map((p) => ({ ...p, held: false }));
        this.show([...taken, ...this.photos].sort((a, b) => a.takenAt - b.takenAt));
        this.run();
    }

    /** Keep photos of one product. Rejects when the phone has no room for them. */
    async add(productId: string, blobs: readonly Blob[], { held = false, background = null }: { held?: boolean; background?: PhotoBackground | null } = {}): Promise<WaitingPhoto[]> {
        const scope = this.scope;
        if (!scope) throw new Error("the photo queue is not open yet");
        const last = this.photos.at(-1)?.takenAt ?? 0;
        const from = Math.max(Date.now(), last + 1);
        const pro = background ? { background } : undefined;
        const added = blobs.map((blob, i): WaitingPhoto => ({ ...scope, id: crypto.randomUUID(), productId, blob, takenAt: from + i, held, refused: false, pro }));
        const kept: WaitingPhoto[] = [];
        try {
            for (const photo of added) {
                await this.storage.put(photo);
                kept.push(photo);
            }
        } catch (error) {
            // All or none: half a set would leave the person guessing which went.
            await Promise.allSettled(kept.map((photo) => this.storage.remove(photo.id)));
            throw error;
        }
        this.show([...this.photos, ...added]);
        this.run();
        return added;
    }

    /** Have a professional one made of a photo still on the camera screen, or not after all. */
    async wish(id: string, background: PhotoBackground | null): Promise<void> {
        const photo = this.photos.find((p) => p.id === id && p.held);
        if (photo) await this.change({ ...photo, pro: background ? { background } : undefined });
    }

    /** The person moved on: what they kept of the last product may go. */
    async release(): Promise<void> {
        const held = this.photos.filter((p) => p.held);
        if (held.length === 0) return;
        this.show(this.photos.map((p) => (p.held ? { ...p, held: false } : p)));
        this.run();
    }

    /** Take a photo back, or drop one the store refused or will not improve. */
    async drop(id: string): Promise<void> {
        this.show(this.photos.filter((p) => p.id !== id));
        await this.storage.remove(id);
    }

    async tryAgain(): Promise<void> {
        const again = this.photos.map((p) => (p.refused ? { ...p, refused: false } : p));
        this.show(again);
        this.run();
    }

    /** Send what may go now. Safe to call at any time. */
    run = (): void => {
        if (this.sending || !this.next()) return;
        this.sending = true;
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        let wentThrough = false;
        this.alone(async () => {
            wentThrough = await this.sendAll();
        })
            .catch((error: unknown) => console.error("[product-photos] queue stopped", error))
            .finally(() => {
                this.sending = false;
                if (!this.next()) return;
                // Added while the last one was finishing: it goes now. Otherwise the line, or another tab, is in the way.
                if (wentThrough) this.run();
                else this.timer = setTimeout(this.run, TRY_AGAIN_MS);
            });
    };

    /** Photos first, oldest first; then what is left to ask for. */
    private next(): WaitingPhoto | undefined {
        const free = this.photos.filter((p) => !p.held && !p.refused && !p.pro?.refused);
        return free.find((p) => !p.pro?.landed) ?? free[0];
    }

    /** False when the line gave no answer and the rest must wait. */
    private async sendAll(): Promise<boolean> {
        for (let photo = this.next(); photo; photo = this.next()) {
            const { pro } = photo;
            try {
                if (pro?.landed) await this.improve(photo, pro);
                else await this.put(photo);
            } catch (error) {
                // No answer: it keeps its place, and the next try starts with it.
                if (isConnectionFailure(error)) return false;
                throw error;
            }
        }
        return true;
    }

    private async put(photo: WaitingPhoto): Promise<void> {
        const { id, pro } = photo;
        try {
            await this.work.send(photo);
        } catch (error) {
            if (isConnectionFailure(error)) throw error;
            console.error("[product-photos] photo refused", error);
            this.show(this.photos.map((p) => (p.id === id ? { ...p, refused: true } : p)));
            return;
        }
        if (pro) await this.change({ ...photo, blob: NO_FILE, pro: { ...pro, landed: true } });
        else await this.finish(id);
        for (const listener of this.sentListeners) listener(photo);
    }

    private async improve(photo: WaitingPhoto, wish: ProWish): Promise<void> {
        try {
            await this.work.improve(photo, wish);
        } catch (error) {
            if (isConnectionFailure(error)) throw error;
            // The photo itself is safe on its product: only this wish did not come true.
            if (!(error instanceof PhotoEditRefused)) console.error("[product-photos] no professional photo", error);
            await this.change({ ...photo, pro: { ...wish, refused: error instanceof PhotoEditRefused ? error.code : "error" } });
            return;
        }
        await this.finish(photo.id);
        for (const listener of this.askedListeners) listener(photo);
    }

    /** Off the phone first: a photo still listed after a reload is only sent again to the same place. */
    private async finish(id: string): Promise<void> {
        await this.storage.remove(id);
        this.show(this.photos.filter((p) => p.id !== id));
    }

    /** In memory first: a photo let go while it is being written down must not come back as it was. */
    private async change(photo: WaitingPhoto): Promise<void> {
        this.show(this.photos.map((p) => (p.id === photo.id ? photo : p)));
        await this.storage.put(photo);
    }

    private show(photos: readonly WaitingPhoto[]): void {
        this.photos = photos;
        if (this.scope) {
            try {
                if (photos.some((p) => !p.pro?.refused)) window.localStorage.setItem(photosWaitingKey(this.scope), "1");
                else window.localStorage.removeItem(photosWaitingKey(this.scope));
            } catch {
                // Storage switched off: photos left behind then go when the photo page opens again.
            }
        }
        this.tell();
    }

    private tell(): void {
        for (const listener of this.listeners) listener();
    }
}

let shared: PhotoQueue | null = null;

/** The app's one queue, sending to the store and starting again when the line is back. */
export function photoQueue(work: PhotoWork): PhotoQueue {
    if (!shared) {
        const queue = new PhotoQueue(work);
        shared = queue;
        subscribeConnection(() => queue.run());
    }
    return shared;
}
