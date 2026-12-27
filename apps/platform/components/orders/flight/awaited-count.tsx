"use client";

import { useState, useSyncExternalStore } from "react";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { isAwaited, onAwaitedChange } from "./awaited-chips";

/** A status chip's number. While an order is flying to the chip it waits, and rolls as the order lands. */
export function AwaitedCount({ chip, value, className }: { chip: string; value: number; className?: string }) {
    const awaited = useSyncExternalStore(onAwaitedChange, () => isAwaited(chip), () => false);
    const [shown, setShown] = useState(value);
    if (!awaited && shown !== value) setShown(value);
    return <RollingNumber value={awaited ? shown : value} duration={0.5} className={className} />;
}
