"use client";

// =====================================================================
// EditorLinkTargetsContext — link destinations that live in the config
// =====================================================================
// The link picker reaches products and categories through their own
// queries, but two kinds of destination exist only in the config being
// edited: the merchant's custom pages (config.custom_pages, served at
// /p/<slug>) and the sections of the page the link is on that a link can go
// down to («#menu», their definitions' `anchor`). EditorShell provides them
// here so every *_href field, however deep in an AutoForm, can offer them
// without each parent threading the config through props.
//
// Outside the provider (unit tests, isolated stories) the lists are empty:
// the picker still opens, it just has none of these to offer.
// =====================================================================

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { CustomPage, LocaleCode, SectionInstance } from "@scheniders/shared";
import { getManifestEntry, sectionDisplayName } from "@/lib/sections-manifest";

/** A section of the page being edited that a link can go down to. */
export interface PageAnchor {
    anchor: string;
    name: string;
}

interface EditorLinkTargets {
    customPages: readonly CustomPage[];
    anchors: readonly PageAnchor[];
}

const EditorLinkTargetsContext = createContext<EditorLinkTargets>({ customPages: [], anchors: [] });

export interface EditorLinkTargetsProviderProps {
    customPages: readonly CustomPage[] | undefined;
    /** The page's sections; none while a part of every page (the header…) is edited. */
    sections?: readonly SectionInstance[];
    locale: LocaleCode;
    children: ReactNode;
}

function anchorsOf(sections: readonly SectionInstance[], locale: LocaleCode): PageAnchor[] {
    const anchors = new Map<string, PageAnchor>();
    for (const section of sections) {
        const entry = section.enabled ? getManifestEntry(section.type) : undefined;
        // The link lands on the first of two alike.
        if (!entry?.anchor || anchors.has(entry.anchor)) continue;
        anchors.set(entry.anchor, { anchor: entry.anchor, name: section.label?.trim() || sectionDisplayName(entry, locale) });
    }
    return [...anchors.values()];
}

export function EditorLinkTargetsProvider({ customPages, sections, locale, children }: EditorLinkTargetsProviderProps) {
    const targets = useMemo(
        () => ({ customPages: customPages ?? [], anchors: anchorsOf(sections ?? [], locale) }),
        [customPages, sections, locale],
    );
    return <EditorLinkTargetsContext.Provider value={targets}>{children}</EditorLinkTargetsContext.Provider>;
}

/** The merchant's custom pages, as the editor currently holds them. */
export function useEditorCustomPages(): readonly CustomPage[] {
    return useContext(EditorLinkTargetsContext).customPages;
}

/** The sections of the page being edited that a link can go down to. */
export function useEditorPageAnchors(): readonly PageAnchor[] {
    return useContext(EditorLinkTargetsContext).anchors;
}
