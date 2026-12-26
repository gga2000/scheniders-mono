"use client";

import { Switch } from "@scheniders/ui/switch";

interface BigSwitchProps {
    /** Said to a screen reader: what it turns on. */
    label: string;
    on: boolean;
    disabled?: boolean;
    onFlip: (on: boolean) => void;
}

/** A switch the size of a thumb: the space around it flips it too. The shared one only slides left to right. */
export function BigSwitch({ label, on, disabled, onFlip }: BigSwitchProps) {
    return (
        <label dir="ltr" className="grid h-14 w-16 shrink-0 place-items-center">
            <Switch aria-label={label} checked={on} disabled={disabled} onCheckedChange={onFlip} className="scale-[1.18]" />
        </label>
    );
}
