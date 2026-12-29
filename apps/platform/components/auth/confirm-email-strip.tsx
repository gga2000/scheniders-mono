"use client";

import { useState, useSyncExternalStore } from "react";
import { LazyPart } from "@/components/layout/lazy-part";
import { useAuth } from "@/hooks/use-auth";
import { EMAIL_CONFIRMED_PARAM, isEmailUnproven } from "@/lib/email-unproven";

const loadLine = () => import("./confirm-email-line").then((m) => m.ConfirmEmailLine);

const neverChanges = () => () => {};
const openedByLink = () => new URLSearchParams(window.location.search).has(EMAIL_CONFIRMED_PARAM);

/**
 * The "confirm your email" line at the top of the pages. It is only ever for a
 * new owner, so nobody else downloads it: it comes when the email is not
 * confirmed yet, or when a pressed confirm link opened this page.
 */
export function ConfirmEmailStrip({ className }: { className?: string }) {
    const { user } = useAuth();
    const fromLink = useSyncExternalStore(neverChanges, openedByLink, () => false);
    // Kept once true: the line cleans the address, and says so when the email gets confirmed.
    const [needed, setNeeded] = useState(false);
    if (!needed && (fromLink || isEmailUnproven(user))) setNeeded(true);
    return <LazyPart load={loadLine} when={needed} props={{ className }} silent />;
}
