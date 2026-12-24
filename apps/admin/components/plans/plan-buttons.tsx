import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/*
 * Grey, not see-through, while it cannot be pressed: `opacity` over the colour
 * mix painted the whole button bright cyan in Chrome, its words unreadable.
 */

/** The page's one dark action: Save, Send, Add. */
export function InkButton({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full bg-[#1E1E1E] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:bg-[#e4e1db] disabled:text-[#5f5b55] dark:bg-white dark:text-[#1E1E1E] dark:disabled:bg-[#3a3a3a] dark:disabled:text-[#b5b5b5]",
        className,
      )}
    />
  );
}

/** A quiet action beside it: Cancel, Show all, History. */
export function QuietButton({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-2 text-[13px] font-semibold text-foreground/80 transition-colors hover:bg-foreground/5 hover:text-foreground disabled:cursor-not-allowed disabled:bg-[#f1eeea] disabled:text-[#5f5b55] dark:disabled:bg-[#2f2f2f] dark:disabled:text-[#b5b5b5]",
        className,
      )}
    />
  );
}
