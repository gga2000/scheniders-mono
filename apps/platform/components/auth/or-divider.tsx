"use client";

import type { ReactNode } from "react";
import { useTextDir } from "@/hooks/use-language";

/** Between the one-tap ways in and the form under them. */
export function OrDivider({ className = "", children }: { className?: string; children: ReactNode }) {
    const dir = useTextDir();
    return (
        <div className={`flex items-center gap-4 ${className}`}>
            <div className="h-px flex-1 bg-[#E2DCCF]" />
            <span dir={dir} className="text-[12.5px] text-[#746E64]">{children}</span>
            <div className="h-px flex-1 bg-[#E2DCCF]" />
        </div>
    );
}
