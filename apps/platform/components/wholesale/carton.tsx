/** One carton with its red tape. `label` is written on it: "1/2". */
export function Carton({ label, className }: { label?: string; className?: string }) {
    return (
        <svg viewBox="0 0 59 52" aria-hidden="true" className={className}>
            <g strokeLinejoin="round" strokeWidth="1.4">
                <path d="M2 16h42v34H2z" fill="#d8a76e" stroke="#d8a76e" />
                <path d="M2 16 14 4h42L44 16z" fill="#e9c08b" stroke="#e9c08b" />
                <path d="M44 16 56 4v34L44 50z" fill="#b98852" stroke="#b98852" />
            </g>
            <path d="M19 16h7L38 4h-7zM19 16h7v9h-7z" fill="#d91f36" />
            {label ? (
                <>
                    <rect x="5" y="29" width="36" height="17" rx="2.5" fill="#fffdf8" />
                    <text x="23" y="42" textAnchor="middle" direction="ltr" fill="#1f1a17" fontSize="13" fontWeight="700" fontFamily="var(--font-fermi-digits)">{label}</text>
                </>
            ) : (
                <>
                    <path d="M8 44v-6M5.5 40.5 8 38l2.5 2.5M15 44v-6M12.5 40.5 15 38l2.5 2.5" fill="none" stroke="#7d5227" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    <rect x="28" y="36" width="12" height="9" rx="1.5" fill="#fffdf8" />
                </>
            )}
        </svg>
    );
}
