// =====================================================================
// Undo and redo that count the words still being typed on the page
// =====================================================================
// The canvas sends the words of a line over after a pause, or when the line
// loses the focus. Pressing the undo arrow takes the focus, but a quick press
// is over before the words arrive: it would take back the step before them,
// and they would then land on top. So while words are on their way the arrow
// is live, and a press waits for them.
// =====================================================================

import { useEffect, useRef } from "react";
import type { UseStoreBuilderV2Return } from "./use-store-builder-v2";

export type EditorHistory = Pick<UseStoreBuilderV2Return, "undo" | "redo" | "can_undo" | "can_redo">;

export function useUndoAfterTyping(
    { undo, redo, can_undo, can_redo }: EditorHistory,
    words_on_their_way: boolean,
): EditorHistory {
    const pressed_ref = useRef(false);

    useEffect(() => {
        if (words_on_their_way || !pressed_ref.current) return;
        pressed_ref.current = false;
        undo();
    }, [words_on_their_way, undo]);

    if (!words_on_their_way) return { undo, redo, can_undo, can_redo };
    return {
        undo: () => {
            pressed_ref.current = true;
        },
        redo,
        can_undo: true,
        // New words are a new step: nothing is left to put back.
        can_redo: false,
    };
}
