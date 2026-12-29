"use client";

// =====================================================================
// EditorShippedSettingsContext: what a section's "Reset" goes back to
// =====================================================================
// A section's own defaults know nothing of the store's template: on them
// the products page would swap the whole catalogue for one row of cards.
// EditorShell answers here with the settings the store's template ships
// for that section, so "Reset to default" puts back what the store started
// with. Outside the provider (unit tests, isolated stories), and for a
// section the template doesn't place, the section's own defaults are used.
// =====================================================================

import { createContext, useContext } from "react";

/** The settings the store's template ships for a section, or null. */
export type ShippedSettings = (sectionId: string) => Promise<Record<string, unknown> | null>;

const EditorShippedSettingsContext = createContext<ShippedSettings | null>(null);

export const EditorShippedSettingsProvider = EditorShippedSettingsContext.Provider;

export function useShippedSettings(): ShippedSettings | null {
    return useContext(EditorShippedSettingsContext);
}
