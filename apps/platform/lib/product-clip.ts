import { CLIP_MAX_BYTES, CLIP_MAX_SECONDS, PRODUCT_CLIPS_BUCKET, type ProductClip } from "@scheniders/shared";
import { uploadFile } from "@/lib/upload-file";

/** Why a video did not become a clip; each has its own words (productClip.error.*). */
export type ClipProblem = "notVideo" | "cannotShrink" | "tooLarge";

export class ClipError extends Error {
    constructor(readonly problem: ClipProblem) {
        super(`product clip: ${problem}`);
        this.name = "ClipError";
    }
}

/** The short side of a clip: twice the width of a card on a phone. */
const SHORT_SIDE = 540;
const FRAMES_PER_SECOND = 30;
/** Together about 1 MB for the longest clip. */
const VIDEO_BITRATE = 900_000;
const AUDIO_BITRATE = 64_000;

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** Seconds as the clip stores them: one decimal, never under 1 (the badge would say 0:00). */
const storedSeconds = (seconds: number) => Math.max(1, Math.round(seconds * 10) / 10);

/** The size a video is shrunk to: its short side at most SHORT_SIDE, never larger than it was. */
export function clipSize(width: number, height: number): { width: number; height: number } {
    const scale = Math.min(1, SHORT_SIDE / Math.min(width, height));
    return { width: even(width * scale), height: even(height * scale) };
}

/** mediabunny is only downloaded once a merchant picks a video. */
async function openVideo(file: Blob) {
    const media = await import("mediabunny");
    const input = new media.Input({ source: new media.BlobSource(file), formats: media.ALL_FORMATS });
    try {
        const track = (await input.canRead()) ? await input.getPrimaryVideoTrack() : null;
        if (!track) throw new ClipError("notVideo");
        return { media, input, track };
    } catch (err) {
        input.dispose();
        throw err;
    }
}

/** How long the video is, in seconds. */
export async function videoSeconds(file: Blob): Promise<number> {
    const { input } = await openVideo(file);
    try {
        return await input.computeDuration();
    } finally {
        input.dispose();
    }
}

export interface MadeClip {
    file: Blob;
    seconds: number;
    sound: boolean;
}

/**
 * Makes the clip on the merchant's own device: up to CLIP_MAX_SECONDS from
 * `start`, small enough for a phone line, in the one format every phone plays
 * (H.264 in MP4) with its index first, so it starts before all of it arrived.
 */
export async function makeClip(file: Blob, start: number, onProgress: (done: number) => void): Promise<MadeClip> {
    const { media, input, track } = await openVideo(file);
    try {
        const length = await input.computeDuration();
        const size = clipSize(await track.getDisplayWidth(), await track.getDisplayHeight());
        const quality = new media.Quality({ bitrate: VIDEO_BITRATE });
        if (!(await track.canDecode()) || !(await media.canEncodeVideo("avc", { ...size, quality }))) {
            return await asItIs(file, media, input, length);
        }
        const target = new media.BufferTarget();
        const audioQuality = new media.Quality({ bitrate: AUDIO_BITRATE });
        const canEncodeSound = await media.canEncodeAudio("aac", { numberOfChannels: 1, sampleRate: 48_000, quality: audioQuality });
        const conversion = await media.Conversion.init({
            input,
            output: new media.Output({ format: new media.Mp4OutputFormat({ fastStart: "in-memory" }), target }),
            tracks: "primary",
            trim: { start, end: Math.min(length, start + CLIP_MAX_SECONDS) },
            video: { ...size, fit: "fill", frameRate: FRAMES_PER_SECOND, codec: "avc", quality, forceTranscode: true, allowTransformationMetadata: false },
            // Some browsers cannot write AAC: a sound track already in AAC is copied, any other is left out.
            audio: canEncodeSound ? { codec: "aac", numberOfChannels: 1, sampleRate: 48_000, quality: audioQuality } : { codec: "aac" },
            // A phone writes where the video was filmed into it: the shop's shoppers get none of that.
            tags: {},
            showWarnings: false,
        });
        if (!conversion.isValid || !conversion.utilizedTracks.some((t) => t.type === "video")) throw new ClipError("cannotShrink");
        conversion.onProgress = onProgress;
        await conversion.execute();
        if (!target.buffer) throw new ClipError("cannotShrink");
        const made = new Blob([target.buffer], { type: "video/mp4" });
        if (made.size > CLIP_MAX_BYTES) throw new ClipError("tooLarge");
        return {
            file: made,
            seconds: storedSeconds(Math.min(CLIP_MAX_SECONDS, length - start)),
            sound: conversion.utilizedTracks.some((t) => t.type === "audio"),
        };
    } finally {
        input.dispose();
    }
}

type OpenVideo = Awaited<ReturnType<typeof openVideo>>;

/** A browser that cannot shrink videos still takes one that is already a small H.264 MP4. */
async function asItIs(file: Blob, media: OpenVideo["media"], input: OpenVideo["input"], length: number): Promise<MadeClip> {
    const video = await input.getPrimaryVideoTrack();
    const isMp4 = (await input.getFormat()) === media.MP4;
    if (!isMp4 || (await video?.getCodec()) !== "avc") throw new ClipError("cannotShrink");
    if (file.size > CLIP_MAX_BYTES || length > CLIP_MAX_SECONDS + 0.5) throw new ClipError("cannotShrink");
    return {
        file: file.type === "video/mp4" ? file : new Blob([file], { type: "video/mp4" }),
        seconds: storedSeconds(length),
        sound: (await input.getPrimaryAudioTrack()) !== null,
    };
}

/** Puts a made clip in the shop's folder and returns what products.clip stores. */
export async function uploadProductClip(clip: MadeClip, tenantId: string): Promise<ProductClip> {
    const path = `${tenantId}/${crypto.randomUUID()}.mp4`;
    // A new clip is a new file, so a shopper's phone may keep it for a year.
    await uploadFile(PRODUCT_CLIPS_BUCKET, path, clip.file, { contentType: "video/mp4", cacheControl: "31536000" });
    return { path, seconds: clip.seconds, sound: clip.sound };
}
