"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { LazyPart } from "@/components/layout/lazy-part";
import { takeSupportOpenLink } from "@/lib/support/open-link";
import { useSupportStore } from "@/store/use-support-store";

export const loadSupportSheet = () => import("./support-sheet").then((m) => m.SupportSheet);

const NO_PROPS = {};

/** On every page: opens the support chat for a support push, and downloads it when it first opens. */
export function SupportHost() {
    const isOpen = useSupportStore((s) => s.isOpen);
    const open = useSupportStore((s) => s.open);
    const close = useSupportStore((s) => s.close);
    const pathname = usePathname();

    // A support push opens the app at ?support=open: open the chat once.
    useEffect(() => {
        const cleaned = takeSupportOpenLink(window.location.href);
        if (cleaned === null) return;
        window.history.replaceState(window.history.state, "", cleaned);
        open();
    }, [pathname, open]);

    return <LazyPart load={loadSupportSheet} when={isOpen} props={NO_PROPS} onFail={close} />;
}
