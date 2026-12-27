import { useState } from "react";

/** `value`, or the last one it had: a sheet on its way out still says what it said. Give it a value that stays the same between draws, never one made on the spot. */
export function useLast<T>(value: T | null): T | null {
    const [last, setLast] = useState(value);
    if (value !== null && value !== last) setLast(value);
    return value ?? last;
}
