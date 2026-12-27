"use client";

import { useId, useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { useT } from "@/lib/console-lang";
import type { SetupStepKey } from "@/lib/shop-setup";
import { cn } from "@/lib/utils";
import { STEP_WORDS } from "./step-words";

/**
 * One stop on the call's line: its mark, its name, what came of it at the
 * right, and, for the open one, what to say and press. A stop with nothing
 * inside is only a line.
 */
export function SetupStep({
  step,
  done,
  current,
  open,
  last,
  result,
  onOpen,
  children,
}: {
  step: SetupStepKey;
  done: boolean;
  current: boolean;
  open: boolean;
  last: boolean;
  result?: ReactNode;
  onOpen: () => void;
  children?: ReactNode;
}) {
  const t = useT();
  const bodyId = useId();
  // What moves is what changed on the call; the page itself is simply there.
  const [first] = useState({ done, open });
  const { icon: Icon, en, ar } = STEP_WORDS[step];
  const name = (
    <>
      <span className={cn("text-[15px]", current || open ? "font-semibold text-foreground" : done ? "text-foreground/70" : "text-foreground/80")}>{t(en, ar)}</span>
      {done && <span className="sr-only">{t("done", "خلصت")}</span>}
      <span className="name-dir ms-auto shrink-0 text-[13px] text-foreground/65">{result}</span>
    </>
  );
  const head = "flex min-h-9 w-full items-center gap-3 rounded-xl text-start";
  return (
    <li aria-current={current ? "step" : undefined} className="flex gap-4">
      <span className="flex flex-col items-center" aria-hidden="true">
        <span
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors",
            done
              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300"
              : current
                ? "bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E]"
                : "border border-[var(--card-border)] text-foreground/60",
            done && !first.done && "motion-safe:animate-pop-in",
          )}
        >
          {done ? <Check className="h-[18px] w-[18px]" /> : <Icon className="h-[18px] w-[18px]" />}
        </span>
        {!last && <span className={cn("w-0.5 flex-1 transition-colors duration-500", done ? "bg-emerald-300 dark:bg-emerald-400/50" : "bg-foreground/10")} />}
      </span>
      <div className={cn("min-w-0 flex-1", !last && (open ? "pb-7" : "pb-5"))}>
        <h3>
          {children ? (
            <button type="button" aria-expanded={open} aria-controls={open ? bodyId : undefined} onClick={onOpen} className={cn(head, "group/step")}>
              {name}
              <ChevronDown className={cn("h-4 w-4 shrink-0 text-foreground/50 transition-transform group-hover/step:text-foreground", open && "rotate-180")} aria-hidden="true" />
            </button>
          ) : (
            <span className={head}>
              {name}
              <span className="w-4 shrink-0" aria-hidden="true" />
            </span>
          )}
        </h3>
        {open && children && (
          <div id={bodyId} className={cn("grid grid-cols-1 gap-3 pt-2", !first.open && "motion-safe:animate-fade-in")}>
            {children}
          </div>
        )}
      </div>
    </li>
  );
}
