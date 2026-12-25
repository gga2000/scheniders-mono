"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface BottomSheetProps {
    title: string;
    /** Under the title. */
    intro?: ReactNode;
    closeLabel: string;
    onClose: () => void;
    /** Keeps its height while what it holds gets shorter, as a list being searched does. */
    tall?: boolean;
    testId?: string;
    children: ReactNode;
}

/** A sheet over a full-screen step: it fills the step, which stays as it was behind it. */
export function BottomSheet({ title, intro, closeLabel, onClose, tall = false, testId, children }: BottomSheetProps) {
    return (
        <div role="dialog" aria-modal="true" aria-label={title} data-testid={testId} className="absolute inset-0 z-10 flex animate-fade-in flex-col bg-black/50">
            <button type="button" tabIndex={-1} aria-hidden onClick={onClose} className={cn("min-h-[12%]", tall ? "shrink-0" : "flex-1")} />
            <div className={cn("min-h-0 animate-window-in space-y-4 overflow-y-auto overscroll-contain rounded-t-[28px] bg-[var(--background)] px-4 pb-[max(24px,env(safe-area-inset-bottom))] pt-5 text-foreground", tall && "flex-1")}>
                <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                        <h2 className="text-xl font-bold leading-snug">{title}</h2>
                        {intro}
                    </div>
                    <button type="button" onClick={onClose} aria-label={closeLabel} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-foreground/8">
                        <X className="h-5 w-5" aria-hidden />
                    </button>
                </div>
                {children}
            </div>
        </div>
    );
}
