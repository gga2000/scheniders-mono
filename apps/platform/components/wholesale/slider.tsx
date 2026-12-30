import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** A red line up to a white handle. */
export function Slider({ min, max, value, className, ...field }: Omit<ComponentProps<"input">, "type"> & { min: number; max: number; value: number }) {
    const share = ((value - min) / (max - min)) * 100;
    return (
        <input
            {...field} type="range" dir="ltr" min={min} max={max} value={value}
            style={{ backgroundImage: `linear-gradient(#d91f36, #d91f36)`, backgroundSize: `calc(${share}% + ${(0.5 - share / 100) * 30}px) 100%` }}
            className={cn(
                "h-3 w-full cursor-pointer appearance-none rounded-full bg-[#f1ebdf] dark:bg-white/[0.08] bg-no-repeat",
                "[&::-webkit-slider-thumb]:size-[30px] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-[6px] [&::-webkit-slider-thumb]:border-[#d91f36] [&::-webkit-slider-thumb]:bg-white",
                "[&::-moz-range-thumb]:size-[18px] [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-[6px] [&::-moz-range-thumb]:border-[#d91f36] [&::-moz-range-thumb]:bg-white",
                className,
            )}
        />
    );
}
