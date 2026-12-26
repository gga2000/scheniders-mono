"use client";

import { Check, ChevronDown } from "lucide-react";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from "@scheniders/ui/dropdown-menu";
import { useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/**
 * A small chip that opens a short menu (hours, percent). The pick saves at
 * once, so there is no save button anywhere in the panel.
 */
export function BotChoice({
    value,
    options,
    render,
    onChange,
    label,
    menuTitle,
    disabled = false,
    isOptionDisabled,
}: {
    value: number;
    options: readonly number[];
    render: (option: number) => string;
    onChange: (option: number) => void;
    label: string;
    menuTitle?: string;
    disabled?: boolean;
    isOptionDisabled?: (option: number) => boolean;
}) {
    const dir = useTextDir();
    return (
        <DropdownMenu dir={dir}>
            <DropdownMenuTrigger asChild disabled={disabled}>
                <button
                    type="button"
                    aria-label={`${label}: ${render(value)}`}
                    className={cn(
                        "inline-flex h-7 shrink-0 items-center gap-1 rounded-[10px] border border-(--card-border) bg-stone-50 px-2.5 text-[13px] font-bold tabular-nums text-foreground transition-colors max-md:h-11 max-md:rounded-full max-md:px-3.5 max-md:text-[15px]",
                        "hover:border-stone-300 hover:bg-stone-100 data-[state=open]:border-stone-400 dark:bg-white/5 dark:hover:bg-white/10",
                        "disabled:cursor-not-allowed disabled:hover:border-(--card-border) disabled:hover:bg-stone-50 dark:disabled:hover:bg-white/5",
                    )}
                >
                    {render(value)}
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-64 min-w-[9.5rem] overflow-y-auto">
                {menuTitle && <DropdownMenuLabel className="text-[11px] font-semibold text-muted-foreground max-md:text-[13px]">{menuTitle}</DropdownMenuLabel>}
                {options.map((option) => (
                    <DropdownMenuItem
                        key={option}
                        disabled={isOptionDisabled?.(option) ?? false}
                        onSelect={() => {
                            if (option !== value) onChange(option);
                        }}
                        className="justify-between gap-3 tabular-nums max-md:min-h-11 max-md:text-[16px]"
                    >
                        <span className={cn(option === value && "font-bold")}>{render(option)}</span>
                        {option === value && <Check className="h-4 w-4 text-green-600" aria-hidden="true" />}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
