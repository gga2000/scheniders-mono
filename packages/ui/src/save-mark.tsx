"use client";

import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { cn } from "@scheniders/shared";
import { DrawnTick } from "./drawn-tick";

const SAVED_MS = 1_600;

/**
 * The mark on a save button: a disk, a spinner while it saves, and a tick that
 * draws itself once it is saved. `saves` changes with every save that went
 * through; one that failed goes straight back to the disk. A button that is
 * dimmed once nothing is left to save stays lit for the tick with
 * `has-[[data-just-saved]]:opacity-100`.
 */
export function SaveMark({ saving, saves, className }: { saving: boolean; saves: number; className?: string }) {
    const [seen, setSeen] = useState(saves);
    const [justSaved, setJustSaved] = useState(false);
    if (seen !== saves) {
        setSeen(saves);
        setJustSaved(saves !== 0);
    }
    useEffect(() => {
        if (!justSaved) return;
        const timer = window.setTimeout(() => setJustSaved(false), SAVED_MS);
        return () => window.clearTimeout(timer);
    }, [justSaved, seen]);

    const size = cn("size-4 shrink-0", className);
    if (saving) return <Loader2 className={cn(size, "animate-spin")} aria-hidden="true" />;
    if (justSaved) return <span data-just-saved="" className="inline-flex"><DrawnTick className={size} /></span>;
    return <Save className={size} aria-hidden="true" />;
}

/** `saves` of a TanStack mutation: when its last save went through, 0 while there is none. */
export const savesOf = (mutation: { isSuccess: boolean; submittedAt: number }): number => (mutation.isSuccess ? mutation.submittedAt : 0);
