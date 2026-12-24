"use client";

import { useEffect, useRef, type RefObject } from "react";
import { currentOpener, trapFocus } from "@scheniders/shared/focus-trap";

/**
 * Focus for a layer that covers the page as soon as it mounts: focus moves
 * into it, Tab stays inside, Escape runs `onEscape`, and focus goes back when
 * it leaves. `step` names the screen the layer shows: a new one takes the
 * focus again, because the button that led to it is gone.
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, step: string, onEscape: () => void): void {
  const escape = useRef(onEscape);
  useEffect(() => {
    escape.current = onEscape;
  });

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    return trapFocus(root, { opener: currentOpener(), onEscape: () => escape.current() });
  }, [ref]);

  useEffect(() => {
    if (document.activeElement === document.body) ref.current?.focus({ preventScroll: true });
  }, [ref, step]);
}
