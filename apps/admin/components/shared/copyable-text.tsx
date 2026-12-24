"use client";

import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { useT } from "@/lib/console-lang";
import { cn } from "@/lib/utils";

interface CopyableTextProps {
  value: string;
  display?: string;
  className?: string;
  iconClassName?: string;
  /** Lets a long value run onto a second line instead of being cut. */
  wrap?: boolean;
}

export function CopyableText({
  value,
  display,
  className,
  iconClassName,
  wrap = false,
}: CopyableTextProps) {
  const t = useT();
  const [copied, setCopied] = useState(false);

  async function handleCopy(e: React.MouseEvent) {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      /* clipboard might be blocked; silently ignore */
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? t("Copied!", "انتسخ") : t(`Copy ${value}`, `انسخ ${value}`)}
      aria-label={copied ? t("Copied", "انتسخ") : t(`Copy ${value}`, `انسخ ${value}`)}
      className={cn(
        "group/copy inline-flex min-w-0 max-w-full items-center gap-1.5 transition-colors text-left",
        "hover:text-[var(--primary)] cursor-copy",
        className
      )}
    >
      <span className={wrap ? "break-words" : "truncate"} title={display ?? value}>{display ?? value}</span>
      <span
        className={cn(
          "shrink-0 transition-all opacity-0 group-hover/copy:opacity-100",
          copied && "opacity-100",
          iconClassName
        )}
      >
        {copied ? (
          <Check className="w-3 h-3 text-[var(--ink-green)]" />
        ) : (
          <Copy className="w-3 h-3 text-foreground/70" />
        )}
      </span>
    </button>
  );
}
