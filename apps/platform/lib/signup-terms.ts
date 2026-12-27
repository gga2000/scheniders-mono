import { TERMS_VERSION } from "@/lib/legal-contact";

/**
 * For the account's app_metadata: that its owner agreed to the terms the line
 * under the button linked to. Only the server writes app_metadata, so an owner
 * cannot change what they agreed to. Nothing for a page that showed no line,
 * or an older version of the terms.
 */
export function agreedTerms(version: string | undefined): { terms?: { version: string; accepted_at: string } } {
    return version === TERMS_VERSION ? { terms: { version, accepted_at: new Date().toISOString() } } : {};
}
