import { geminiAudioSeconds } from "@/lib/gemini-order-extractor";
import type { VoiceKind } from "@/lib/support/voice";
import { measureRecording, type RecordingMeasure } from "@/lib/voice/recording-seconds";

/**
 * Seconds past a recorder's own stop that a recording may run: the browser
 * stops the recorder at the limit, and the last chunk can land a moment
 * after. Also how far a container's timeline may run past the sound its
 * frames hold (the last frame's own length, a rounded duration).
 */
export const RECORDING_GRACE_SECONDS = 5;

/**
 * How long a recording plays: counted from its own frames, with what its
 * container states, or, for a file that reader cannot count, as Google
 * measures it (free). Throws when neither can say; the caller refuses the
 * recording then.
 */
export async function recordingLength(bytes: Buffer, kind: VoiceKind): Promise<RecordingMeasure> {
    return measureRecording(bytes, kind) ?? { seconds: await geminiAudioSeconds(bytes, kind.contentType), statedSeconds: null };
}

/**
 * Whether a recording is longer than the recorder that made it allows, or
 * its container's timeline runs past the sound its frames hold by more than
 * the grace: a decoder that fills the gap would play, and bill, the longer
 * length (audit N-06).
 */
export function tooLong(length: RecordingMeasure, maxSeconds: number): boolean {
    if (length.seconds > maxSeconds + RECORDING_GRACE_SECONDS) return true;
    return length.statedSeconds !== null && length.statedSeconds > length.seconds + RECORDING_GRACE_SECONDS;
}
