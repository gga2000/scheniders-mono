import { useId } from "react";
import { Switch } from "@scheniders/ui/switch";
import { cn } from "@/lib/utils";
import { CARD } from "./look";

/** One yes or no, with what it means under it. The whole card can be pressed. */
export function ToggleCard({ title, sub, on, onChange, disabled, className }: { title: string; sub: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean; className?: string }) {
    const id = useId();
    return (
        <label htmlFor={id} className={cn(CARD, "flex cursor-pointer items-center justify-between gap-4 rounded-[18px] px-4 py-3.5", disabled && "cursor-default opacity-60", className)}>
            <span className="grid min-w-0 gap-0.5">
                <span className="text-base font-bold text-foreground">{title}</span>
                <span id={`${id}-sub`} className="text-sm font-medium leading-relaxed text-muted-foreground">{sub}</span>
            </span>
            <Switch id={id} aria-describedby={`${id}-sub`} checked={on} disabled={disabled} onCheckedChange={onChange} className="data-[state=checked]:bg-[#1f7a4a] data-[state=unchecked]:bg-foreground/20" />
        </label>
    );
}
