/**
 * Living page backdrop: a fine neutral dot grid that drifts slowly, with a
 * soft twinkle where patches of dots darken and fade. Pure CSS (styles in globals.css under
 * "Ambient backdrop"), so no JS runs per frame. Only `opacity` and `transform`
 * animate, which the browser composites on the GPU without repainting.
 *
 * It sits at the bottom of the app's stacking context (`-z-10` inside the
 * `isolate` root in DashboardLayout), so it is always behind cards, toolbars
 * and the header glass, never on top of them. Reduced motion: still dots only.
 * Not on phones, where a layer that never stops moving only costs battery.
 */
export function AmbientBackdrop() {
    return (
        <div aria-hidden="true" className="ambient-backdrop pointer-events-none fixed inset-0 -z-10 overflow-hidden max-md:hidden">
            <div className="ambient-backdrop__dots" />
            <div className="ambient-backdrop__twinkle ambient-backdrop__twinkle--a" />
            <div className="ambient-backdrop__twinkle ambient-backdrop__twinkle--b" />
        </div>
    );
}
