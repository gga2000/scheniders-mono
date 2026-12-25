import { photoFromFile } from "./shrink";

/** A JPEG this size or under goes up as it is. */
const AS_IS_BYTES = 1.5 * 1024 * 1024;
/** A picture in one of these keeps its format (a see-through PNG, a moving GIF) up to what the store takes. */
const KEEPS_FORMAT = new Set(["image/png", "image/webp", "image/gif", "image/svg+xml", "image/avif"]);
const KEEP_FORMAT_BYTES = 5 * 1024 * 1024;

/**
 * The picked photo as it should be uploaded: a phone's big photo is made
 * smaller here, and an iPhone's own format becomes a JPEG where the browser
 * can open it. Throws UnreadablePhotoError when it cannot.
 */
export async function photoReadyToUpload(file: File): Promise<File> {
    if (KEEPS_FORMAT.has(file.type) && file.size <= KEEP_FORMAT_BYTES) return file;
    if (file.type === "image/jpeg" && file.size <= AS_IS_BYTES) return file;
    const photo = await photoFromFile(file);
    return new File([photo], `${file.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" });
}
