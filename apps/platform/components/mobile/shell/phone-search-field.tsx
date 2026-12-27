"use client";

import { Search, X } from "lucide-react";
import type { Ref } from "react";
import { cn } from "@/lib/utils";

interface PhoneSearchFieldProps {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    /** Says what the X does. */
    clearLabel: string;
    onFocus?: () => void;
    onBlur?: () => void;
    inputRef?: Ref<HTMLInputElement>;
    /** What it lies on: the grey page, or a white sheet. */
    on?: "page" | "sheet";
    className?: string;
}

/** The search of a phone page: typed in place, with an X once there is something to wipe. The keyboard's own search key closes the keyboard. */
export function PhoneSearchField({ value, onChange, placeholder, clearLabel, onFocus, onBlur, inputRef, on = "page", className }: PhoneSearchFieldProps) {
    return (
        <form
            role="search"
            onSubmit={(event) => {
                event.preventDefault();
                if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
            }}
            className={cn("min-w-0 flex-1", className)}
        >
            <label className={cn("flex h-12 items-center gap-2.5 rounded-full ps-4 pe-1 text-[var(--foreground-muted)]", on === "sheet" ? "bg-foreground/[0.06]" : "bg-[var(--card-bg)]")}>
                <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
                <input
                    ref={inputRef}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    onFocus={onFocus}
                    onBlur={onBlur}
                    placeholder={placeholder}
                    aria-label={placeholder}
                    enterKeyHint="search"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    // The pill itself shows where the typing goes; the app's yellow focus ring would cut across it.
                    className="h-full min-w-0 flex-1 bg-transparent text-[16px] font-medium text-foreground outline-none! ring-0! placeholder:text-[var(--foreground-muted)]"
                />
                {value && (
                    <button
                        type="button"
                        // Wiping what was typed keeps the keyboard up, for the next word.
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => onChange("")}
                        aria-label={clearLabel}
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-full active:bg-foreground/[0.06]"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                )}
            </label>
        </form>
    );
}
