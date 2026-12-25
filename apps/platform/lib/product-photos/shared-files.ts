/**
 * Photos sent here with the phone's Share button. The service worker
 * (public/sw.js) takes them in, leaves them in this cache and opens the page.
 */
export const SHARED_PHOTOS_CACHE = "fermi-shared-photos";

/** Hands over the shared photos, once: a reload of the page must not add them again. */
export async function takeSharedPhotos(): Promise<File[]> {
    if (typeof caches === "undefined") return [];
    const cache = await caches.open(SHARED_PHOTOS_CACHE);
    const files: File[] = [];
    for (const request of await cache.keys()) {
        const kept = await cache.match(request);
        if (!kept) continue;
        const blob = await kept.blob();
        files.push(new File([blob], `shared-${files.length + 1}`, { type: blob.type }));
    }
    await caches.delete(SHARED_PHOTOS_CACHE);
    return files;
}
