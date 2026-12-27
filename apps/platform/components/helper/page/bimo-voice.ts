import { bellRingsFor } from "@/hooks/use-notification-chime";
import { TUNES, type Note, type Saying, type Tune } from "@/lib/helper/bimo/page/tunes";

/**
 * Bimo's voice: every tone is a drop of water, made here and not played from a
 * file. A tune is made once, in the background, brought to the loudness of the
 * others, and kept.
 */

/** His key, in hertz: a high, bright E. */
const KEY = 659.26;
const RATE = 44_100;
/** The room he sings in, in seconds, and how much of it is heard. */
const ROOM = 0.45;
const ECHO = 0.32;
/** How loud a tune is on average and at most. Under the bell (public/sounds), which has to be heard from the next room. */
const LOUDNESS = 0.06;
const PEAK = 0.3;
/** Softer than this is the tail of a drop, and does not count. */
const TAIL = 0.02;
/** Seconds the last drop takes to die away. */
const FADES = 0.75;
/** He has something else to do by then. */
const TOO_LATE_MS = 2_600;

const hertz = (tone: number) => KEY * 2 ** (tone / 12);

/** The sound of a small room, a little different in each ear. */
function room(context: BaseAudioContext): AudioBuffer {
    const buffer = context.createBuffer(2, RATE * ROOM, RATE);
    for (const ear of [0, 1]) {
        const data = buffer.getChannelData(ear);
        let soft = 0;
        for (let i = 0; i < data.length; i++) {
            soft += (Math.random() * 2 - 1 - soft) * 0.45;
            data[i] = soft * Math.exp((-i / RATE) * 13) * Math.min(1, i / 300);
        }
    }
    return buffer;
}

/** A tone that begins at once and dies away by itself, `bends` seconds after it came up from another one. */
function ring(to: AudioNode, at: number, { from, hz, loud, fades, bends }: { from: number; hz: number; loud: number; fades: number; bends: number }): void {
    const { context } = to;
    const tone = new OscillatorNode(context);
    const gain = new GainNode(context, { gain: 0 });
    tone.frequency.setValueAtTime(from, at);
    tone.frequency.exponentialRampToValueAtTime(hz, at + bends);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + 0.006);
    gain.gain.setTargetAtTime(0, at + 0.006, fades / 3);
    tone.connect(gain).connect(to);
    tone.start(at);
    tone.stop(at + fades * 2.4);
}

/** One drop: a round tone that pops up from under it, a lighter one above, and a sparkle. */
function drop(to: AudioNode, { at, tone, long, loud = 1, from }: Note, higher: number): void {
    const hz = hertz(tone + higher);
    const start = 0.02 + at;
    ring(to, start, { from: from === undefined ? hz * 0.62 : hertz(from + higher), hz, loud, fades: Math.max(0.16, long * 1.1), bends: from === undefined ? 0.035 : 0.07 });
    ring(to, start, { from: hz * 1.4, hz: hz * 2, loud: loud * 0.2, fades: 0.09, bends: 0.03 });
    ring(to, start + 0.02, { from: hz * 4, hz: hz * 4, loud: loud * 0.05, fades: 0.06, bends: 0.03 });
}

async function make({ notes, quiet = 1 }: Tune, higher: number): Promise<AudioBuffer> {
    const ends = Math.max(...notes.map(({ at, long }) => at + long));
    const context = new OfflineAudioContext(2, Math.ceil((ends + FADES) * RATE), RATE);
    const mouth = new GainNode(context);
    mouth.connect(context.destination);
    mouth.connect(new ConvolverNode(context, { buffer: room(context) })).connect(new GainNode(context, { gain: ECHO })).connect(context.destination);
    for (const note of notes) drop(mouth, note, higher);
    const made = await context.startRendering();
    const ears = [made.getChannelData(0), made.getChannelData(1)];
    let [most, sum, count] = [0, 0, 0];
    for (const ear of ears) {
        for (const value of ear) {
            const size = Math.abs(value);
            most = Math.max(most, size);
            if (size < TAIL) continue;
            sum += size * size;
            count++;
        }
    }
    const by = quiet * Math.min(PEAK / most, LOUDNESS / Math.sqrt(sum / count));
    // The very end goes down to nothing, so that it never clicks.
    for (const ear of ears) for (let i = 0; i < ear.length; i++) ear[i] *= by * Math.min(1, (ear.length - 1 - i) / 2_000);
    return made;
}

const kept = new Map<string, Promise<AudioBuffer>>();
let speaker: AudioContext | null = null;
let singing = 0;
/** What waits for the bell. Only the last of it is sung. */
let waits: symbol | null = null;

/**
 * Sings it, `higher` by so many half tones. A new order rings the bell first:
 * he waits until that is over, and says nothing when it takes too long. Silent
 * until the merchant has pressed something here: before that a browser lets no
 * page make a sound.
 */
export async function sing(what: Saying, higher = 0): Promise<void> {
    if (typeof AudioContext === "undefined" || !navigator.userActivation?.hasBeenActive) return;
    const key = `${what} ${higher}`;
    const tune = kept.get(key) ?? make(TUNES[what], higher);
    kept.set(key, tune);
    const asked = performance.now();
    const made = await tune;
    const rings = bellRingsFor();
    if (rings > 0) {
        const mine = (waits = Symbol(what));
        await new Promise((over) => window.setTimeout(over, rings));
        if (waits !== mine) return;
    }
    if (document.hidden || performance.now() - asked > TOO_LATE_MS) return;
    speaker ??= new AudioContext();
    const out = speaker;
    singing++;
    await out.resume();
    const source = new AudioBufferSourceNode(out, { buffer: made });
    source.connect(out.destination);
    source.onended = () => {
        singing--;
        // An open speaker keeps the computer busy, also with nothing to play.
        if (singing === 0) void out.suspend();
    };
    source.start();
}
