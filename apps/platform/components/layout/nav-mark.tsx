/** The small gold mark beside a menu line: the one thing its page waits for («اربطه»). */
export function NavMark({ children }: { children: string }) {
    return (
        <span className="inline-block rounded-full bg-[#ffd29a] px-2 py-0.5 text-[11px] font-bold leading-4 text-[#1f1a17]">
            {children}
        </span>
    );
}
