/** A tick that draws itself once when it appears: something was saved or done. */
export function DrawnTick({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
            <path d="M5 13l4 4L19 7" pathLength={1} className="motion-draw" />
        </svg>
    );
}
