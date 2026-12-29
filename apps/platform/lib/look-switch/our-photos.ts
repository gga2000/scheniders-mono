import type { StoreConfigV2 } from "@scheniders/shared";
import { atomsOf, isBase } from "./fields";
import { isPlatformPhoto } from "./platform-words";

/** A drawn mark, or the wide print of a photo counted already. */
const NOT_ONE_MORE_PHOTO = /icon|logo|mascot|moon|avatar|wide/;

/** Our own pictures a store's shown parts still stand on, each once: a look
 *  opens with them, and its merchant swaps them for their own. */
export function ourPhotosIn(config: StoreConfigV2): string[] {
    const found = new Set<string>();
    const look = (value: unknown, key: string): void => {
        if (Array.isArray(value)) value.forEach((v) => look(v, key));
        else if (isBase(value)) Object.entries(value).forEach(([k, v]) => look(v, k));
        else if (!NOT_ONE_MORE_PHOTO.test(key)) {
            for (const atom of atomsOf(value, key, false)) if (atom.kind === "photo" && isPlatformPhoto(atom.value)) found.add(atom.value);
        }
    };
    for (const page of config.pages) for (const part of page.sections) if (part.enabled) look(part.base, "");
    return [...found];
}
