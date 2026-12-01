import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { voiceKind } from "@/lib/support/voice";
import { measureRecording } from "./recording-seconds";
import { tooLong } from "./recording-length";
import { VOICE_ORDER_MAX_SECONDS } from "./voice-order-limits";
import { VOICE_TYPING_MAX_SECONDS } from "./voice-typing-limits";

/*
 * Gemini bills a listen by its length; the routes measured only bytes, so a
 * 2 MB file at a very low bit rate could hold hours (audit, 29 Nov 2026).
 * The fixtures are real files: chrome-recorder-* come from Chromium's
 * MediaRecorder at the app's 32 kbit/s, the rest from ffmpeg (the
 * fragmented AAC one is laid out like iPhone Safari's recordings).
 */

function fixture(name: string): Uint8Array {
    return new Uint8Array(readFileSync(join(__dirname, "__fixtures__", name)));
}

function measured(bytes: Uint8Array) {
    const kind = voiceKind(bytes);
    if (!kind) throw new Error("not a recording");
    return measureRecording(bytes, kind);
}

function seconds(name: string): number | null {
    return measured(fixture(name))?.seconds ?? null;
}

/** Counted the old way (frames only): a recording file's sound as recordingSeconds returned it. */
const recordingSeconds = (bytes: Uint8Array, kind: Parameters<typeof measureRecording>[1]) => measureRecording(bytes, kind)?.seconds ?? null;

describe("measureRecording", () => {
    it.each([
        ["chrome-recorder-3s.webm"],
        ["speech-3s.webm"],
        ["speech-3s.ogg"],
        ["speech-3s.m4a"],
        ["speech-3s-fragmented.m4a"],
    ])("counts %s as about 3 seconds", (name) => {
        const s = seconds(name);
        expect(s).not.toBeNull();
        expect(s).toBeGreaterThan(2.5);
        expect(s).toBeLessThan(3.7);
    });

    it("counts a low bit rate file by its frames, not its size (18 KB, 40 s)", () => {
        const s = seconds("long-40s-low-rate.ogg");
        expect(s).toBeGreaterThan(39);
        expect(s).toBeLessThan(41);
        expect(tooLong({ seconds: s ?? 0, statedSeconds: null }, VOICE_TYPING_MAX_SECONDS)).toBe(true);
        expect(tooLong({ seconds: s ?? 0, statedSeconds: null }, VOICE_ORDER_MAX_SECONDS)).toBe(false);
    });

    it("cannot be fooled by a cut-off or rewritten file", () => {
        const ogg = fixture("speech-3s.ogg");
        // Cut mid-page: unmeasured, so the route measures it another way or refuses.
        const cut = ogg.slice(0, ogg.length - 1);
        expect(recordingSeconds(cut, voiceKind(cut) ?? { ext: "ogg", contentType: "audio/ogg" })).toBeNull();
        // The granule position (the length a file states) is ignored: zero it on every page.
        const zeroed = ogg.slice();
        for (let i = 0; i + 14 < zeroed.length; i += 1) {
            if (zeroed[i] === 0x4f && zeroed[i + 1] === 0x67 && zeroed[i + 2] === 0x67 && zeroed[i + 3] === 0x53) zeroed.fill(0, i + 6, i + 14);
        }
        const kind = voiceKind(zeroed);
        expect(kind).not.toBeNull();
        expect(recordingSeconds(zeroed, kind ?? { ext: "ogg", contentType: "audio/ogg" })).toBeGreaterThan(2.5);
    });

    it("leaves a file it cannot read unmeasured", () => {
        const webm = fixture("speech-3s.webm");
        const garbage = webm.slice();
        garbage.fill(0, 40);
        expect(recordingSeconds(garbage, { ext: "webm", contentType: "audio/webm" })).toBeNull();
        expect(recordingSeconds(webm, { ext: "m4a", contentType: "audio/mp4" })).toBeNull();
        // Chromium's audio/mp4 holds Opus, not AAC (the app records WebM
        // there; iPhone Safari's MP4 is AAC): Google measures that one.
        expect(seconds("chrome-recorder-3s.m4a")).toBeNull();
    });
});

/*
 * Audit N-06: the frames were summed and the container's own timeline never
 * read, so a decoder that fills gaps in it (RFC 7845 §4.1 allows that for
 * Ogg) could play, and bill, far longer than was counted. The files below are
 * the real fixtures with their timeline rewritten, or built here byte by byte.
 */

/** Ogg's page checksum (CRC-32, polynomial 0x04c11db7, not reflected), so a rewritten page is still a valid one. */
function oggCrc(page: Uint8Array): number {
    let crc = 0;
    for (const byte of page) {
        crc ^= byte << 24;
        for (let bit = 0; bit < 8; bit += 1) crc = crc & 0x80000000 ? (crc << 1) ^ 0x04c11db7 : crc << 1;
    }
    return crc >>> 0;
}

/** The fixture with the last page's granule position set to `granule`, its checksum made right again. */
function oggEndingAt(granule: bigint): Uint8Array {
    const ogg = fixture("speech-3s.ogg").slice();
    const view = new DataView(ogg.buffer);
    let last = 0;
    for (let at = 0; at + 27 <= ogg.length; ) {
        last = at;
        const segments = ogg[at + 26];
        let size = 27 + segments;
        for (let i = 0; i < segments; i += 1) size += ogg[at + 27 + i];
        at += size;
    }
    view.setBigInt64(last + 6, granule, true);
    view.setUint32(last + 22, 0, true);
    view.setUint32(last + 22, oggCrc(ogg.subarray(last)), true);
    return ogg;
}

/** Where the box `type` starts in an MP4 (its size field), the `nth` one. */
function boxAt(bytes: Uint8Array, type: string, nth = 0): number {
    const code = [...type].map((c) => c.charCodeAt(0));
    let seen = 0;
    for (let i = 4; i + 4 <= bytes.length; i += 1) {
        if (code.every((c, k) => bytes[i + k] === c) && seen++ === nth) return i - 4;
    }
    throw new Error(`no ${type} box`);
}

/** WebM built from elements: an 8-byte size, or unknown (as MediaRecorder leaves Segment and Cluster). */
const UNKNOWN = -1;
function element(id: number[], body: number[], size = body.length): number[] {
    const length = size === UNKNOWN ? [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff] : [0x01, ...Array.from({ length: 7 }, (_, i) => Math.floor(size / 256 ** (6 - i)) % 256)];
    return [...id, ...length, ...body];
}
const uint = (value: number, bytes: number) => Array.from({ length: bytes }, (_, i) => Math.floor(value / 256 ** (bytes - 1 - i)) % 256);
const text = (value: string) => [...value].map((c) => c.charCodeAt(0));
/** One 20 ms Opus packet (CELT, one frame) in a SimpleBlock of track 1, `at` ticks into its cluster. */
const block = (at: number) => element([0xa3], [0x81, ...uint(at & 0xffff, 2), 0x80, 0xf8, 0x00, 0x00]);
/** A cluster with `count` 20 ms blocks from `timecode` (ms). */
const cluster = (timecode: number, count: number) =>
    element([0x1f, 0x43, 0xb6, 0x75], [...element([0xe7], uint(timecode, 4)), ...Array.from({ length: count }, (_, i) => block(i * 20)).flat()], UNKNOWN);
function webm(clusters: number[][], info: number[] = []): Uint8Array {
    return new Uint8Array([
        ...element([0x1a, 0x45, 0xdf, 0xa3], element([0x42, 0x82], text("webm"))),
        ...element(
            [0x18, 0x53, 0x80, 0x67],
            [
                ...element([0x15, 0x49, 0xa9, 0x66], [...element([0x2a, 0xd7, 0xb1], uint(1_000_000, 3)), ...info]),
                ...element([0x16, 0x54, 0xae, 0x6b], element([0xae], element([0x86], text("A_OPUS")))),
                ...clusters.flat(),
            ],
            UNKNOWN,
        ),
    ]);
}

describe("measureRecording: what the container states (N-06)", () => {
    it.each([
        ["chrome-recorder-3s.webm"],
        ["speech-3s.webm"],
        ["speech-3s.ogg"],
        ["speech-3s.m4a"],
        ["speech-3s-fragmented.m4a"],
        ["long-40s-low-rate.ogg"],
    ])("reads %s's own timeline as about what its frames hold", (name) => {
        const length = measured(fixture(name));
        expect(length?.statedSeconds).not.toBeNull();
        expect(Math.abs((length?.statedSeconds ?? 0) - (length?.seconds ?? 0))).toBeLessThan(0.5);
    });

    it("refuses an Ogg whose last granule position states an hour", () => {
        const length = measured(oggEndingAt(BigInt(48_000 * 3_600 + 312)));
        expect(length?.seconds).toBeGreaterThan(2.5);
        expect(length?.statedSeconds).toBeCloseTo(3_600, 0);
        expect(tooLong(length ?? { seconds: 0, statedSeconds: null }, VOICE_ORDER_MAX_SECONDS)).toBe(true);
    });

    it("keeps an Ogg whose granule positions state less, or nothing (the frames still count)", () => {
        const zeroed = measured(oggEndingAt(BigInt(0)));
        expect(zeroed?.seconds).toBeGreaterThan(2.5);
        expect(tooLong(zeroed ?? { seconds: 99, statedSeconds: null }, VOICE_ORDER_MAX_SECONDS)).toBe(false);
    });

    it("refuses a WebM whose last cluster starts an hour in, and keeps one whose blocks run on", () => {
        const gap = measured(webm([cluster(0, 100), cluster(3_600_000, 1)]));
        expect(gap?.seconds).toBeCloseTo(2.02, 2);
        expect(gap?.statedSeconds).toBeCloseTo(3_600.02, 2);
        expect(tooLong(gap ?? { seconds: 0, statedSeconds: null }, VOICE_ORDER_MAX_SECONDS)).toBe(true);

        const even = measured(webm([cluster(0, 100), cluster(2_000, 100)]));
        expect(even).toEqual({ seconds: 4, statedSeconds: 4 });
        expect(tooLong(even ?? { seconds: 99, statedSeconds: null }, VOICE_ORDER_MAX_SECONDS)).toBe(false);
    });

    it("refuses a WebM whose stated Duration runs past its blocks", () => {
        const duration = element([0x44, 0x89], [...new Uint8Array(new Float64Array([600_000]).buffer)].reverse());
        const length = measured(webm([cluster(0, 50)], duration));
        expect(length).toEqual({ seconds: 1, statedSeconds: 600 });
        expect(tooLong(length ?? { seconds: 0, statedSeconds: null }, VOICE_TYPING_MAX_SECONDS)).toBe(true);
    });

    it("refuses an MP4 whose track, edit list or sample timeline states an hour", () => {
        const base = fixture("speech-3s.m4a");
        // mdhd (version 0): duration in the track's time scale (48 kHz).
        const track = base.slice();
        new DataView(track.buffer).setUint32(boxAt(track, "mdhd") + 8 + 16, 48_000 * 3_600);
        // elst: one edit, its duration in the movie's time scale (1000).
        const edit = base.slice();
        new DataView(edit.buffer).setUint32(boxAt(edit, "elst") + 8 + 8, 1_000 * 3_600);
        // stts: the first run of samples each lasting a second instead of 1024 samples.
        const timeline = base.slice();
        new DataView(timeline.buffer).setUint32(boxAt(timeline, "stts") + 8 + 12, 48_000 * 30);
        for (const file of [track, edit, timeline]) {
            const length = measured(file);
            expect(length?.seconds).toBeCloseTo(3.03, 1);
            expect(length?.statedSeconds ?? 0).toBeGreaterThan(3_000);
            expect(tooLong(length ?? { seconds: 0, statedSeconds: null }, VOICE_ORDER_MAX_SECONDS)).toBe(true);
        }
    });

    it("refuses a fragmented MP4 whose last fragment starts an hour in", () => {
        const file = fixture("speech-3s-fragmented.m4a").slice();
        // tfdt (version 1): the last fragment's decode time, in the track's time scale.
        const last = [...Array(6).keys()].map((n) => boxAt(file, "tfdt", n)).at(-1) ?? 0;
        expect(file[last + 8]).toBe(1);
        new DataView(file.buffer).setBigUint64(last + 12, BigInt(48_000 * 3_600));
        const length = measured(file);
        expect(length?.seconds).toBeCloseTo(3.03, 1);
        expect(length?.statedSeconds).toBeCloseTo(3_600.47, 1);
        expect(tooLong(length ?? { seconds: 0, statedSeconds: null }, VOICE_ORDER_MAX_SECONDS)).toBe(true);
    });

    it("leaves a file whose sample table claims more than the box holds unmeasured", () => {
        const file = fixture("speech-3s-fragmented.m4a").slice();
        new DataView(file.buffer).setUint32(boxAt(file, "trun") + 8 + 4, 0xffffffff);
        expect(measured(file)).toBeNull();
    });
});

describe("tooLong", () => {
    const counted = (seconds: number) => ({ seconds, statedSeconds: seconds });

    it("allows the recorder's own limit plus a moment", () => {
        expect(tooLong(counted(60), VOICE_ORDER_MAX_SECONDS)).toBe(false);
        expect(tooLong(counted(64.9), VOICE_ORDER_MAX_SECONDS)).toBe(false);
        expect(tooLong(counted(66), VOICE_ORDER_MAX_SECONDS)).toBe(true);
    });

    it("allows a stated timeline up to the grace past the frames, and one Google measured", () => {
        expect(tooLong({ seconds: 20, statedSeconds: 25 }, VOICE_ORDER_MAX_SECONDS)).toBe(false);
        expect(tooLong({ seconds: 20, statedSeconds: 25.1 }, VOICE_ORDER_MAX_SECONDS)).toBe(true);
        expect(tooLong({ seconds: 20, statedSeconds: null }, VOICE_ORDER_MAX_SECONDS)).toBe(false);
    });
});
