"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { currentOpener, returnFocus, trapFocus } from "@scheniders/shared/focus-trap";
import { forwardRef, useEffect, useRef, useState, type ComponentPropsWithoutRef, type ElementRef } from "react";

/**
 * Radix's dialog content, except that closing it hands focus back to whatever
 * opened it. Radix only does that for a `Dialog.Trigger`; our windows are opened
 * with `open={...}`, so without this focus drops to the top of the page.
 * Use it inside a `Dialog.Portal`, in place of `Dialog.Content`.
 */
export const FocusReturnContent = forwardRef<
    ElementRef<typeof DialogPrimitive.Content>,
    ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ onCloseAutoFocus, ...props }, ref) => {
    // The portal mounts this as the window opens. Read while rendering: an
    // `autoFocus` field inside takes the focus before any effect runs.
    const [opener] = useState(currentOpener);
    return (
        <DialogPrimitive.Content
            ref={ref}
            {...props}
            onCloseAutoFocus={(e) => {
                onCloseAutoFocus?.(e);
                if (e.defaultPrevented) return;
                e.preventDefault();
                returnFocus(opener);
            }}
        />
    );
});
FocusReturnContent.displayName = "FocusReturnContent";

/**
 * Focus for a hand-made window (its own `role="dialog"` markup, no Radix):
 * focus moves in on open, Tab stays inside, and focus goes back to the opener on
 * close. Put the returned ref on the `role="dialog"` element. `onEscape` closes
 * the window; leave it out when the window handles Escape itself.
 */
export function useModalFocus<T extends HTMLElement>(open: boolean, onEscape?: () => void): (node: T | null) => void {
    const [root, setRoot] = useState<T | null>(null);
    const [wasOpen, setWasOpen] = useState(false);
    const [opener, setOpener] = useState<HTMLElement | null>(null);
    // While rendering, for the same reason as above.
    if (open !== wasOpen) {
        setWasOpen(open);
        if (open) setOpener(currentOpener());
    }

    const escape = useRef(onEscape);
    useEffect(() => {
        escape.current = onEscape;
    });
    const closesOnEscape = Boolean(onEscape);

    useEffect(() => {
        if (!open || !root) return;
        return trapFocus(root, {
            opener,
            onEscape: closesOnEscape ? () => escape.current?.() : undefined,
        });
    }, [open, root, opener, closesOnEscape]);

    return setRoot;
}
