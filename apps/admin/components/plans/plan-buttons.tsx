import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** The page's one dark action: Save, Send, Add. */
export function InkButton({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full bg-[#1E1E1E] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-[#1E1E1E]",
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
        "inline-flex items-center justify-center gap-2 rounded-full border border-[var(--card-border)] bg-white/70 px-4 py-2 text-[13px] font-semibold text-foreground/80 transition-colors hover:bg-foreground/5 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white/5",
        className,
      )}
    />
  );
}
