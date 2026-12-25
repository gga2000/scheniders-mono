/** From this far under the loudest so far (in decibels) a sound counts as nothing. */
const RANGE_DB = 34;
/** A quiet microphone never counts as louder than this, or its own hiss would fill the range. */
const FAINTEST_PEAK_DB = -42;

/**
 * How loud the person talks, 0 to 1, for as long as they do. `onLevel` gets
 * null at the end, and is never called where the loudness can't be had.
 * Returns what ends it.
 */
export function hearLoudness(onLevel: (level: number | null) => void): () => void {
    const end = new AbortController();
    // Only for show: the words come without it.
    listen(onLevel, end.signal).catch((error: unknown) => console.warn("No loudness from the microphone", error));
    return () => end.abort();
}

async function listen(onLevel: (level: number | null) => void, signal: AbortSignal): Promise<void> {
    // Chrome and its relatives on a computer. On phones and in Safari a second listener takes the microphone away from the one that writes the words.
    const { userAgentData } = navigator as Navigator & { userAgentData?: { mobile: boolean } };
    if (!userAgentData || userAgentData.mobile) return;
    // Never the one to ask for the microphone.
    const { state } = await navigator.permissions.query({ name: "microphone" });
    if (state !== "granted" || signal.aborted) return;

    // As it is: the browser's cleaning would even out what is loud and what is not.
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const context = new AudioContext();
    const stop = () => {
        stream.getTracks().forEach((track) => track.stop());
        void context.close();
        onLevel(null);
    };
    if (signal.aborted) return stop();
    signal.addEventListener("abort", stop, { once: true });

    const analyser = new AnalyserNode(context, { fftSize: 1024 });
    context.createMediaStreamSource(stream).connect(analyser);
    const wave = new Float32Array(analyser.fftSize);
    let peak = FAINTEST_PEAK_DB;
    const hear = () => {
        if (signal.aborted) return;
        analyser.getFloatTimeDomainData(wave);
        const power = wave.reduce((sum, sample) => sum + sample * sample, 0) / wave.length;
        const loud = 10 * Math.log10(power + 1e-10);
        peak = Math.max(FAINTEST_PEAK_DB, loud, peak - 0.03);
        onLevel(Math.min(1, Math.max(0, 1 + (loud - peak) / RANGE_DB)));
        requestAnimationFrame(hear);
    };
    hear();
}
