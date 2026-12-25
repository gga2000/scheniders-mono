/** Light passing over a picture that is loading or being made. Its box must cut off what is outside. */
export function LightSweep() {
    return (
        <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            <span className="motion-sweep absolute inset-0 bg-gradient-to-r from-transparent via-white/60 to-transparent [transform:translateX(-100%)]" />
        </span>
    );
}
