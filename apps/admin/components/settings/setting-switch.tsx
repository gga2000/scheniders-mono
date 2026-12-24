import { cn } from "@/lib/utils";

/** The one on/off switch of the Settings cards. Its words sit beside it, in a label or `label`. */
export function SettingSwitch({
  checked,
  disabled,
  onChange,
  label,
  testId,
  className,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  /** Names the switch where no <label> wraps it. */
  label?: string;
  testId?: string;
  className?: string;
}) {
  return (
    <input
      type="checkbox"
      role="switch"
      checked={checked}
      disabled={disabled}
      aria-label={label}
      onChange={(e) => onChange(e.target.checked)}
      data-testid={testId}
      className={cn(
        "relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-foreground/20 transition-colors checked:bg-[#1E1E1E] disabled:cursor-not-allowed disabled:opacity-50 dark:checked:bg-white",
        "before:absolute before:left-0.5 before:top-0.5 before:h-5 before:w-5 before:rounded-full before:bg-white before:shadow before:transition-transform before:content-[''] checked:before:translate-x-5 motion-reduce:before:transition-none dark:checked:before:bg-[#1E1E1E]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/40",
        className,
      )}
    />
  );
}
