"use client";

import { useState } from "react";

/**
 * True once `value` has changed since the component mounted: the cue to play a
 * "this just changed" animation, and never on first paint or on a row that
 * scrolled back into a virtual list.
 */
export function useJustChanged<T>(value: T): boolean {
    const [seen, setSeen] = useState({ value, changed: false });
    if (seen.value !== value) setSeen({ value, changed: true });
    return seen.changed || seen.value !== value;
}
