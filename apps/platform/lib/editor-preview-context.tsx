"use client";

// =====================================================================
// EditorPreviewContext: what the canvas shows of the page being edited
// =====================================================================
// The preview measures every section it draws. EditorShell hands those
// measures here so a section's row and its form, however deep, can say when
// the section isn't showing in the store. Outside the provider (unit tests,
// isolated stories) nothing is known about the canvas, so nothing is said.
// =====================================================================

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { SectionInstance } from "@scheniders/shared";
import type { BridgeSectionRect } from "@/hooks/use-iframe-bridge";
import { sectionsNotShowing, type NotShowing } from "@/lib/section-showing";

const EditorPreviewContext = createContext<ReadonlyMap<string, NotShowing>>(new Map());

export interface EditorPreviewProviderProps {
    sections: readonly SectionInstance[];
    onProductPage: boolean;
    rects: readonly BridgeSectionRect[];
    children: ReactNode;
}

export function EditorPreviewProvider({ sections, onProductPage, rects, children }: EditorPreviewProviderProps) {
    // The rects change with every scroll; the sections drawn at no height
    // only when the page itself changes, so the list is what is kept.
    const undrawn = rects.flatMap((r) => (r.rect.height < 1 ? [r.section_id] : [])).join("\n");
    const notShowing = useMemo(
        () => sectionsNotShowing(sections, new Set(undrawn.split("\n")), { onProductPage }),
        [sections, undrawn, onProductPage],
    );
    return <EditorPreviewContext.Provider value={notShowing}>{children}</EditorPreviewContext.Provider>;
}

/** Why this section isn't showing in the store, or undefined when it is. */
export function useSectionNotShowing(sectionId: string): NotShowing | undefined {
    return useContext(EditorPreviewContext).get(sectionId);
}
