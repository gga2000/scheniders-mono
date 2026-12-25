"use client";

import { useEffect, useRef, useState } from "react";
import { useMutationState } from "@tanstack/react-query";
import { Check, CloudUpload, WifiOff } from "lucide-react";
import { useGuideSetup } from "@/components/merchant-guide/guide-setup-store";
import { useConnection } from "@/hooks/use-connection";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** A save this old is worth a word; most land well under a second. */
const SLOW_SAVE_MS = 6_000;
/** How long the "back online" note stays. */
const BACK_NOTE_MS = 3_500;

/**
 * One small note for a weak line: whether the internet is cut, what is still
 * being saved, and how many changes wait. Nothing shows while all is well.
 * While a change waits, closing the page asks first, because it is only held
 * in this page.
 */
export function ConnectionStatus() {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const connection = useConnection();
    const barHeight = useGuideSetup((s) => s.bottomInset);
    const submittedAt = useMutationState({
        filters: { status: "pending" },
        select: (mutation) => mutation.state.submittedAt,
    });
    const waiting = submittedAt.length;
    const down = connection !== "online";

    // Turns true once the oldest running save passes SLOW_SAVE_MS.
    const oldest = waiting > 0 ? Math.min(...submittedAt) : null;
    const [slowSince, setSlowSince] = useState<number | null>(null);
    useEffect(() => {
        if (oldest === null) return;
        const timer = setTimeout(() => setSlowSince(oldest), Math.max(0, oldest + SLOW_SAVE_MS - Date.now()));
        return () => clearTimeout(timer);
    }, [oldest]);
    const slow = oldest !== null && slowSince === oldest;

    const trouble = down || slow;
    const holding = trouble && waiting > 0;
    useEffect(() => {
        if (!holding) return;
        const ask = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener("beforeunload", ask);
        return () => window.removeEventListener("beforeunload", ask);
    }, [holding]);

    // After trouble that held changes or cut the line, say it is over.
    const [back, setBack] = useState<"back" | "backSaved" | null>(null);
    const seen = useRef({ down: false, held: false });
    useEffect(() => {
        if (trouble) {
            seen.current = { down: seen.current.down || down, held: seen.current.held || holding };
            return;
        }
        const { down: wasDown, held } = seen.current;
        if (!wasDown || waiting > 0) return;
        seen.current = { down: false, held: false };
        setBack(held ? "backSaved" : "back");
        const timer = setTimeout(() => setBack(null), BACK_NOTE_MS);
        return () => clearTimeout(timer);
    }, [trouble, down, holding, waiting]);

    if (!trouble && !back) return null;

    const text = !trouble
        ? t(`connection.${back}`)
        : holding && down
            ? t("connection.waiting", { count: waiting })
            : slow && !down
                ? t("connection.slow")
                : t(`connection.${connection}`);
    const Icon = !trouble ? Check : holding ? CloudUpload : WifiOff;

    return (
        <div
            role="status"
            data-connection-status={trouble ? (down ? connection : "slow") : "back"}
            className={cn(
                "pointer-events-none fixed inset-x-4 z-[70] mx-auto flex w-fit max-w-full items-center gap-2.5 rounded-full px-4 py-2.5 text-sm font-semibold shadow-lg",
                "bottom-[calc(1.25rem+var(--bar)+env(safe-area-inset-bottom))] max-md:bottom-[calc(5.5rem+env(safe-area-inset-bottom))]",
                "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2",
                trouble ? "bg-[#1E1E1E] text-white" : "bg-[var(--pastel-mint)] text-black",
            )}
            style={{ ["--bar" as string]: `${barHeight}px` }}
        >
            <Icon className={cn("h-4 w-4 shrink-0", trouble && "text-amber-300")} aria-hidden="true" />
            <span dir={textDir} className="min-w-0">{text}</span>
        </div>
    );
}
