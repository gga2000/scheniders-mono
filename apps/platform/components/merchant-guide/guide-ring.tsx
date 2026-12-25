const R = 9;
const C = 2 * Math.PI * R;

/** The guide's progress as a small ring. */
export function GuideRing({ done, total, color = "#E5243B" }: { done: number; total: number; color?: string }) {
    return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 -rotate-90" aria-hidden="true">
            <circle cx="12" cy="12" r={R} fill="none" stroke="rgb(255 255 255 / 0.25)" strokeWidth="3" />
            <circle
                cx="12"
                cy="12"
                r={R}
                fill="none"
                stroke={color}
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={`${total ? (C * done) / total : 0} ${C}`}
                style={{ transition: "stroke-dasharray 0.6s ease" }}
            />
        </svg>
    );
}
