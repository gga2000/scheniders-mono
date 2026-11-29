import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { voiceKind } from "@/lib/support/voice";
import { recordingSeconds } from "./recording-seconds";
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

function seconds(name: string): number | null {
    const bytes = fixture(name);
    const kind = voiceKind(bytes);
    if (!kind) throw new Error(`${name} is not a recording`);
    return recordingSeconds(bytes, kind);
}

describe("recordingSeconds", () => {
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
        expect(tooLong(s ?? 0, VOICE_TYPING_MAX_SECONDS)).toBe(true);
        expect(tooLong(s ?? 0, VOICE_ORDER_MAX_SECONDS)).toBe(false);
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

describe("tooLong", () => {
    it("allows the recorder's own limit plus a moment", () => {
        expect(tooLong(60, VOICE_ORDER_MAX_SECONDS)).toBe(false);
        expect(tooLong(64.9, VOICE_ORDER_MAX_SECONDS)).toBe(false);
        expect(tooLong(66, VOICE_ORDER_MAX_SECONDS)).toBe(true);
    });
});
