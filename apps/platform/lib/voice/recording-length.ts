import { geminiAudioSeconds } from "@/lib/gemini-order-extractor";
import type { VoiceKind } from "@/lib/support/voice";
import { recordingSeconds } from "@/lib/voice/recording-seconds";

/**
 * Seconds past a recorder's own stop that a recording may run: the browser
 * stops the recorder at the limit, and the last chunk can land a moment
 * after.
 */
export const RECORDING_GRACE_SECONDS = 5;

/**
 * How long a recording plays: counted from its own frames, or, for a file
 * that reader cannot count, as Google measures it (free). Throws when neither
 * can say; the caller refuses the recording then.
 */
export async function recordingLength(bytes: Buffer, kind: VoiceKind): Promise<number> {
    return recordingSeconds(bytes, kind) ?? geminiAudioSeconds(bytes, kind.contentType);
}

/** Whether a recording is longer than the recorder that made it allows. */
export function tooLong(seconds: number, maxSeconds: number): boolean {
    return seconds > maxSeconds + RECORDING_GRACE_SECONDS;
}
