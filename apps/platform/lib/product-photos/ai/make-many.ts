import { makePhoto, type PhotoJob } from "./make-photo";
import type { PhotoAi } from "./provider";
import { finishTry, tellPhotosReady } from "./records";
import { reportStep } from "./report";

/** Photos made side by side: the most one run takes, fifty, are then done in about a minute. */
const AT_ONCE = 8;
/** No photo is begun after this: the run is cut off at 300 seconds, and the AI may take 120 for one. */
const LAST_START_MS = 165_000;

/** Makes many photos in this one run. Like makePhoto it never throws; one there was no time for is written down as failed, so the merchant can ask for it again. */
export async function makePhotos(ai: PhotoAi, jobs: readonly PhotoJob[], now: () => number = Date.now): Promise<void> {
    const began = now();
    const left = [...jobs];
    const lane = async () => {
        for (let job = left.shift(); job; job = left.shift()) {
            if (now() - began < LAST_START_MS) await makePhoto(ai, job);
            else await tooLate(job.id);
        }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, lane));
}

async function tooLate(id: string): Promise<void> {
    try {
        await finishTry(id, { failure: "error" });
        await tellPhotosReady(id);
    } catch (error) {
        await reportStep("write-down", error, { id });
    }
}
