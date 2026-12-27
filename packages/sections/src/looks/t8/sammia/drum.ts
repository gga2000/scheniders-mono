// The rhythm the speaker plays: jurjina, the ten quick steps of Iraqi song,
// struck on a drum made of two short sounds. The page's movement and the
// sound follow one clock, so the cone jumps on the beat with the sound off.

/** Ten steps, three and two and two and three: how hard each one is hit. */
const BAR = [1, 0, 0.22, 0.72, 0, 0.94, 0, 0.72, 0, 0.3] as const;
const LOW = [true, false, false, false, false, true, false, false, false, false] as const;
const STEP = 122;

/** How much of the last hit is still in the air at this moment, 0 to 1. */
export function beatAt(ms: number): number {
  const at = ms / STEP;
  const now = Math.floor(at);
  let most = 0;
  for (let k = 0; k < 4; k++) {
    const hit = BAR[(((now - k) % 10) + 10) % 10];
    most = Math.max(most, hit * Math.exp(-((at - now + k) * STEP) / 88));
  }
  return most;
}

export interface Drum {
  /** The first time only from a press: a browser lets nothing sound before one. */
  play: () => void;
  stop: () => void;
  /** How loud it is, whether it plays now or later. */
  level: (level: number) => void;
}

const loudness = (level: number) => (level / 10) ** 1.6 * 0.85;

export function makeDrum(): Drum {
  let audio: AudioContext | null = null;
  let out: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let timer = 0;
  let next = 0;
  let loud = 0;

  const hit = (when: number, hard: number, low: boolean) => {
    if (!audio || !out || !noise) return;
    const body = audio.createOscillator();
    const swell = audio.createGain();
    body.frequency.setValueAtTime(low ? 168 : 640, when);
    body.frequency.exponentialRampToValueAtTime(low ? 58 : 430, when + (low ? 0.09 : 0.03));
    swell.gain.setValueAtTime(hard * (low ? 1 : 0.24), when);
    swell.gain.exponentialRampToValueAtTime(0.001, when + (low ? 0.44 : 0.07));
    body.connect(swell).connect(out);
    body.start(when);
    body.stop(when + 0.5);

    const skin = audio.createBufferSource();
    const band = audio.createBiquadFilter();
    const snap = audio.createGain();
    skin.buffer = noise;
    band.type = "bandpass";
    band.frequency.value = low ? 900 : 3100;
    band.Q.value = 0.8;
    snap.gain.setValueAtTime(hard * (low ? 0.16 : 0.5), when);
    snap.gain.exponentialRampToValueAtTime(0.001, when + (low ? 0.05 : 0.09));
    skin.connect(band).connect(snap).connect(out);
    skin.start(when);
    skin.stop(when + 0.12);
  };

  /** Writes the next few steps down, a little ahead of time. */
  const ahead = () => {
    if (!audio) return;
    const now = performance.now();
    next = Math.max(next, Math.ceil(now / STEP));
    for (; next * STEP < now + 260; next++) {
      const hard = BAR[next % 10];
      if (hard > 0) hit(audio.currentTime + (next * STEP - now) / 1000, hard, LOW[next % 10]);
    }
  };

  const make = () => {
    audio = new AudioContext();
    const soft = audio.createDynamicsCompressor();
    out = audio.createGain();
    out.gain.value = 0;
    out.connect(soft).connect(audio.destination);
    noise = audio.createBuffer(1, audio.sampleRate / 8, audio.sampleRate);
    const grain = noise.getChannelData(0);
    for (let i = 0; i < grain.length; i++) grain[i] = Math.random() * 2 - 1;
  };

  const tune = () => {
    if (audio && out) out.gain.setTargetAtTime(loud, audio.currentTime, 0.04);
  };

  return {
    play: () => {
      if (!audio) make();
      void audio?.resume();
      tune();
      clearInterval(timer);
      ahead();
      timer = window.setInterval(ahead, 90);
    },
    stop: () => {
      clearInterval(timer);
      void audio?.suspend();
    },
    level: (to) => {
      loud = loudness(to);
      tune();
    },
  };
}
