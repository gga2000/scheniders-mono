import { useId } from "react";

/**
 * The light/dark button's icon: the look a press gives, a moon in the light and
 * a sun in the dark. The dark class on the page picks it, so the server's first
 * page is right too. Styles and motion: styles/motion.css.
 */
export function SunMoon({ className }: { className?: string }) {
    const bitten = useId();
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={`sun-moon ${className ?? ""}`} aria-hidden="true">
            <mask id={bitten}>
                <rect width="24" height="24" fill="#fff" />
                <circle className="sun-moon-bite" cx="17" cy="7.5" r="7.5" fill="#000" />
            </mask>
            <g mask={`url(#${bitten})`}>
                <circle className="sun-moon-disc" cx="12" cy="12" r="9" />
            </g>
            <path className="sun-moon-rays" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M12 2v2M12 20v2M2 12h2M20 12h2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
        </svg>
    );
}
