import type { VoiceKind } from "@/lib/support/voice";

/**
 * How long a recording plays, read from its own frames, so a paid Gemini
 * listen can be refused before it is sent. Gemini bills audio by length
 * (32 tokens a second), not by bytes: a 2 MB file at a very low bit rate can
 * hold hours of sound, so a size cap alone does not bound the bill.
 *
 * The length is counted the way a player decodes the file, never taken from
 * a duration the file states about itself (a sender can write any number
 * there):
 * - Ogg and WebM (Chrome, Android, Firefox, Brave): every Opus packet's
 *   first byte says how many 2.5-60 ms frames it holds; the packets are
 *   summed.
 * - MP4 (iPhone Safari): every AAC frame is 1024 samples; frames are counted
 *   from the sample tables and divided by the sample rate the decoder uses.
 *
 * Returns null when the file is not one this reader can count (another
 * codec, laced WebM blocks, a malformed box): the caller then measures it
 * another way or refuses it, never sends it unmeasured.
 */
export function recordingSeconds(bytes: Uint8Array, kind: VoiceKind): number | null {
    try {
        if (kind.ext === "ogg") return oggOpusSeconds(bytes);
        if (kind.ext === "webm") return webmOpusSeconds(bytes);
        return mp4AacSeconds(bytes);
    } catch {
        // A cut-off or malformed file: unmeasured, which the caller handles.
        return null;
    }
}

/* ------------------------------------------------------------------ Opus */

const OPUS_RATE = 48_000;

/** Samples (at 48 kHz) one Opus packet decodes to, from its TOC byte (RFC 6716 §3.1). */
function opusPacketSamples(packet: Uint8Array): number | null {
    // An empty packet is a lost or skipped one: no sound.
    if (packet.length === 0) return 0;
    const toc = packet[0];
    const config = toc >> 3;
    let frameSamples: number;
    if (config < 12) frameSamples = [480, 960, 1920, 2880][config & 3]; // SILK 10/20/40/60 ms
    else if (config < 16) frameSamples = [480, 960][config & 1]; // Hybrid 10/20 ms
    else frameSamples = [120, 240, 480, 960][config & 3]; // CELT 2.5/5/10/20 ms
    const code = toc & 3;
    let frames: number;
    if (code === 0) frames = 1;
    else if (code < 3) frames = 2;
    else {
        if (packet.length < 2) return null;
        frames = packet[1] & 0x3f;
    }
    const samples = frames * frameSamples;
    // A packet holds at most 120 ms of sound.
    return samples > 5_760 ? null : samples;
}

/* ------------------------------------------------------------------- Ogg */

function oggOpusSeconds(b: Uint8Array): number | null {
    const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    // Per logical stream: the packet being put together and how many packets
    // it has finished (the first two are the Opus headers, not sound).
    const streams = new Map<number, { parts: Uint8Array[]; done: number }>();
    let samples = 0;
    let pos = 0;
    while (pos < b.length) {
        if (pos + 27 > b.length || view.getUint32(pos) !== 0x4f676753 /* "OggS" */ || b[pos + 4] !== 0) return null;
        const serial = view.getUint32(pos + 14, true);
        const segments = b[pos + 26];
        let body = pos + 27 + segments;
        if (body > b.length) return null;
        let stream = streams.get(serial);
        if (!stream) {
            stream = { parts: [], done: 0 };
            streams.set(serial, stream);
        }
        for (let i = 0; i < segments; i += 1) {
            const length = b[pos + 27 + i];
            if (body + length > b.length) return null;
            stream.parts.push(b.subarray(body, body + length));
            body += length;
            // A segment under 255 bytes ends the packet.
            if (length < 255) {
                const packet = concat(stream.parts);
                stream.parts = [];
                if (stream.done === 0) {
                    if (!startsWith(packet, "OpusHead")) return null;
                } else if (stream.done > 1) {
                    const n = opusPacketSamples(packet);
                    if (n === null) return null;
                    samples += n;
                }
                stream.done += 1;
            }
        }
        pos = body;
    }
    if (streams.size === 0) return null;
    return samples / OPUS_RATE;
}

/* ------------------------------------------------------------------ WebM */

const EBML_HEADER = 0x1a45dfa3;
/** Elements whose children are read in place (their size is not skipped). */
const WEBM_PARENTS = new Set([
    0x18538067, // Segment
    0x1f43b675, // Cluster
    0xa0, // BlockGroup
    0x1654ae6b, // Tracks
    0xae, // TrackEntry
]);
const WEBM_CODEC_ID = 0x86;
const WEBM_SIMPLE_BLOCK = 0xa3;
const WEBM_BLOCK = 0xa1;

/** An EBML variable-length number at `pos`: its value and byte length. */
function vint(b: Uint8Array, pos: number, keepMarker: boolean): { value: number; length: number; unknown: boolean } | null {
    const first = b[pos];
    if (first === undefined || first === 0) return null;
    let length = 1;
    while (!(first & (0x80 >> (length - 1)))) length += 1;
    if (pos + length > b.length) return null;
    let value = keepMarker ? first : first & (0xff >> length);
    let allOnes = (first & (0xff >> length)) === 0xff >> length;
    for (let i = 1; i < length; i += 1) {
        value = value * 256 + b[pos + i];
        if (b[pos + i] !== 0xff) allOnes = false;
    }
    return { value, length, unknown: !keepMarker && allOnes };
}

function webmOpusSeconds(b: Uint8Array): number | null {
    let samples = 0;
    let opusTracks = 0;
    let pos = 0;
    while (pos < b.length) {
        const id = vint(b, pos, true);
        if (!id || id.length > 4) return null;
        const size = vint(b, pos + id.length, false);
        if (!size) return null;
        const data = pos + id.length + size.length;
        if (WEBM_PARENTS.has(id.value)) {
            // Read the children in place; MediaRecorder leaves Segment and
            // Cluster sizes unknown, which this needs no size for.
            pos = data;
            continue;
        }
        // Any other element must say how long it is.
        if (size.unknown) return null;
        const end = data + size.value;
        // A cut-off last element: the decoder stops there too.
        if (end > b.length) break;
        if (id.value === EBML_HEADER) {
            if (pos !== 0) return null;
        } else if (id.value === WEBM_CODEC_ID) {
            if (new TextDecoder().decode(b.subarray(data, end)) !== "A_OPUS") return null;
            opusTracks += 1;
        } else if (id.value === WEBM_SIMPLE_BLOCK || id.value === WEBM_BLOCK) {
            const track = vint(b, data, false);
            if (!track) return null;
            const flags = b[data + track.length + 2];
            // Laced blocks pack several packets; MediaRecorder never writes them.
            if (flags === undefined || (flags & 0x06) !== 0) return null;
            const n = opusPacketSamples(b.subarray(data + track.length + 3, end));
            if (n === null) return null;
            samples += n;
        }
        pos = end;
    }
    if (opusTracks === 0) return null;
    return samples / OPUS_RATE;
}

/* ------------------------------------------------------------------- MP4 */

/** Boxes whose children are read (everything else is skipped by its size). */
const MP4_PARENTS = new Set(["moov", "trak", "mdia", "minf", "stbl", "moof", "traf", "mvex"]);

/** AAC sampling frequency index (ISO 14496-3 §1.6.3.4). */
const AAC_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

function mp4AacSeconds(b: Uint8Array): number | null {
    const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let frames = 0;
    let rate: number | null = null;
    let tracks = 0;

    const walk = (from: number, to: number): boolean => {
        let pos = from;
        while (pos + 8 <= to) {
            let size = view.getUint32(pos);
            const type = String.fromCharCode(b[pos + 4], b[pos + 5], b[pos + 6], b[pos + 7]);
            let header = 8;
            if (size === 1) {
                if (pos + 16 > to) return false;
                size = Number(view.getBigUint64(pos + 8));
                header = 16;
            } else if (size === 0) {
                size = to - pos;
            }
            if (size < header || pos + size > to) return false;
            const data = pos + header;
            const end = pos + size;
            if (MP4_PARENTS.has(type)) {
                if (type === "trak") tracks += 1;
                if (!walk(data, end)) return false;
            } else if (type === "stsd") {
                // Full box, entry count, then sample entries: each must be AAC.
                const entries = view.getUint32(data + 4);
                let entry = data + 8;
                for (let i = 0; i < entries; i += 1) {
                    const entrySize = view.getUint32(entry);
                    const format = String.fromCharCode(b[entry + 4], b[entry + 5], b[entry + 6], b[entry + 7]);
                    if (format !== "mp4a" || entrySize < 36 || entry + entrySize > end) return false;
                    const entryRate = aacRate(b, entry + 36, entry + entrySize);
                    if (entryRate === null || (rate !== null && rate !== entryRate)) return false;
                    rate = entryRate;
                    entry += entrySize;
                }
            } else if (type === "stsz") {
                frames += view.getUint32(data + 8);
            } else if (type === "trun") {
                frames += view.getUint32(data + 4);
            }
            pos = end;
        }
        return true;
    };

    if (!walk(0, b.length) || tracks !== 1 || rate === null) return null;
    return (frames * 1024) / rate;
}

/** The decoder's sample rate from an mp4a entry's esds AudioSpecificConfig. */
function aacRate(b: Uint8Array, from: number, to: number): number | null {
    // Find the esds box among the mp4a entry's children.
    const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let pos = from;
    while (pos + 8 <= to) {
        const size = view.getUint32(pos);
        if (size < 8 || pos + size > to) return null;
        if (String.fromCharCode(b[pos + 4], b[pos + 5], b[pos + 6], b[pos + 7]) === "esds") {
            return esdsRate(b.subarray(pos + 12, pos + size));
        }
        pos += size;
    }
    return null;
}

/** Walks the ES descriptors down to DecoderSpecificInfo (tag 5) and reads its rate. */
function esdsRate(d: Uint8Array): number | null {
    let pos = 0;
    while (pos < d.length) {
        const tag = d[pos];
        let length = 0;
        let i = pos + 1;
        // Descriptor sizes are 7 bits a byte, high bit = more.
        for (let n = 0; n < 4; n += 1) {
            const byte = d[i];
            if (byte === undefined) return null;
            i += 1;
            length = (length << 7) | (byte & 0x7f);
            if (!(byte & 0x80)) break;
        }
        if (tag === 0x03) {
            // ES_Descriptor: ES_ID (2), flags (1), then optional fields.
            const flags = d[i + 2];
            let next = i + 3;
            if (flags & 0x80) next += 2;
            if (flags & 0x40) next += 1 + d[next];
            if (flags & 0x20) next += 2;
            pos = next;
        } else if (tag === 0x04) {
            // DecoderConfigDescriptor: 13 fixed bytes, then its children.
            pos = i + 13;
        } else if (tag === 0x05) {
            return ascRate(d.subarray(i, i + length));
        } else {
            pos = i + length;
        }
    }
    return null;
}

/** The core sample rate in an AudioSpecificConfig (one AAC frame = 1024 of these). */
function ascRate(asc: Uint8Array): number | null {
    if (asc.length < 2) return null;
    let objectType = asc[0] >> 3;
    let bit = 5;
    if (objectType === 31) {
        objectType = 32 + (((asc[0] & 0x07) << 3) | (asc[1] >> 5));
        bit = 11;
    }
    const readBits = (n: number): number | null => {
        let value = 0;
        for (let k = 0; k < n; k += 1) {
            const byte = asc[(bit + k) >> 3];
            if (byte === undefined) return null;
            value = (value << 1) | ((byte >> (7 - ((bit + k) & 7))) & 1);
        }
        bit += n;
        return value;
    };
    const index = readBits(4);
    if (index === null) return null;
    if (index === 15) return readBits(24);
    return AAC_RATES[index] ?? null;
}

/* --------------------------------------------------------------- helpers */

function concat(parts: Uint8Array[]): Uint8Array {
    if (parts.length === 1) return parts[0];
    const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
    let at = 0;
    for (const p of parts) {
        out.set(p, at);
        at += p.length;
    }
    return out;
}

function startsWith(packet: Uint8Array, text: string): boolean {
    if (packet.length < text.length) return false;
    for (let i = 0; i < text.length; i += 1) if (packet[i] !== text.charCodeAt(i)) return false;
    return true;
}
