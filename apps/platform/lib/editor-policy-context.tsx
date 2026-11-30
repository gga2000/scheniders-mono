"use client";

// =====================================================================
// EditorPolicyContext — what the policy pages are written from
// =====================================================================
// A policy page with no text of the merchant's own shows the policy
// written from the shop's settings (shared/policy-pages). The section
// panel tells the merchant where that page stands and lets them accept it
// or start their own text from it, so it needs the facts the storefront
// writes it from (policyFactsFor) and the page being edited.
//
// Outside the provider (unit tests, isolated stories) the panel shows no
// review card.
// =====================================================================

import { createContext, useContext } from "react";
import type { PolicyFacts } from "@scheniders/shared/policy-pages";

export interface EditorPolicyContextValue {
    /** The system page whose sections the panel edits; null on a custom
     *  page, which is never a policy page. */
    pageId: string | null;
    facts: PolicyFacts;
}

const EditorPolicyContext = createContext<EditorPolicyContextValue | null>(null);

export const EditorPolicyProvider = EditorPolicyContext.Provider;

export function useEditorPolicyContext(): EditorPolicyContextValue | null {
    return useContext(EditorPolicyContext);
}
