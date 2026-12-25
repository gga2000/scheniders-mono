/** This project's own storage. Files of any other project would be resized at our cost. */
const STORAGE_HOST = "sduvpgqwhxragxtxztur.supabase.co";

/**
 * Hosts allowed in each app's next.config `images.remotePatterns`. Anything else
 * (a pasted link on another host, a `blob:` preview) is shown as it is.
 */
export function isOptimizableImage(src: string): boolean {
    try {
        const url = new URL(src);
        if (url.protocol !== "https:") return false;
        if (url.hostname === "images.unsplash.com") return true;
        return url.hostname === STORAGE_HOST && url.pathname.startsWith("/storage/v1/object/public/");
    } catch {
        // A relative or malformed URL is not something the optimizer can fetch.
        return false;
    }
}
