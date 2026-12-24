"use client";

// =====================================================================
// CanvasTextHint — "tap any text and type", until the merchant has
// =====================================================================
// Writing on the page has no button to find, so the canvas says it once:
// the line leaves for good after the first words are typed there.
// =====================================================================

import { useEffect, useState } from "react";
import { PencilLine } from "lucide-react";
import type { LocaleCode } from "@scheniders/shared";
import { STRINGS, t } from "@/lib/editor-i18n";

const KNOWN_KEY = "schneiders.builder.canvas_text.known";

export function CanvasTextHint({
    locale,
    typing,
}: {
    locale: LocaleCode;
    /** A line is being typed on right now. */
    typing: boolean;
}): React.ReactElement | null {
    const [known, setKnown] = useState(true);
    useEffect(() => {
        try {
            setKnown(window.localStorage.getItem(KNOWN_KEY) === "1");
        } catch {
            // Storage is off (private window): say it each visit.
            setKnown(false);
        }
    }, []);
    useEffect(() => {
        if (!typing) return;
        setKnown(true);
        try {
            window.localStorage.setItem(KNOWN_KEY, "1");
        } catch {
            /* storage is off: the hint shows again next visit */
        }
    }, [typing]);
    if (known) return null;
    return (
        <p
            data-testid="canvas-text-hint"
            className="pointer-events-none absolute bottom-3 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-(--card-border) bg-(--card-bg) px-3 py-1.5 text-xs font-semibold text-foreground shadow-(--card-shadow)"
        >
            <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
            {t(STRINGS.canvas_text.hint, locale)}
        </p>
    );
}
