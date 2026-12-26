import type { ReactNode } from "react";
import { LastUsedBadge } from "@/components/auth/last-used-badge";

/** A one-tap way in (fingerprint, Google): white tile that lifts on hover. */
export function QuickButton({
    onClick,
    disabled,
    lastUsed = false,
    testId,
    children,
}: {
    onClick: () => void;
    disabled: boolean;
    lastUsed?: boolean;
    testId?: string;
    children: ReactNode;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            data-testid={testId}
            className="relative flex h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#E2DCCF] bg-white text-[15px] font-semibold text-[#1E1E1E] shadow-[0_1px_2px_rgba(30,30,30,0.05)] transition hover:-translate-y-px hover:border-[#1E1E1E] hover:shadow-[0_8px_20px_-12px_rgba(30,30,30,0.35)] active:translate-y-0 disabled:pointer-events-none disabled:opacity-50"
        >
            {children}
            {lastUsed && <LastUsedBadge floating />}
        </button>
    );
}
