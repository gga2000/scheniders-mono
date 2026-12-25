"use client";

import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import { QUIET_BUTTON } from "@/components/shared/kit";
import { useT } from "@/lib/console-lang";
import type { PartHelp } from "@/lib/system-status-help";
import { cn } from "@/lib/utils";

/** A step's words, each name to look for on another site whole and ready to copy. */
function StepWords({ step }: { step: string }) {
  return step.split("`").map((piece, i) =>
    i % 2 === 0 ? (
      piece
    ) : (
      <code key={i} dir="ltr" className="whitespace-nowrap rounded-md bg-foreground/[0.06] px-1.5 py-0.5 font-mono text-xs font-medium">
        {piece}
      </code>
    ),
  );
}

/**
 * Under a red or amber part, in its own row: what it means for shops and the
 * team, the next step, and the button that opens the place it is done. On a
 * wide card it starts under the part's name.
 */
export function PartHelpLine({ help, said = [] }: { help: PartHelp; /** What went wrong word for word: a line for each stopped job, or the order's own fault. */ said?: string[] }) {
  const t = useT();
  const { link } = help;
  const Icon = link?.newTab ? ExternalLink : ArrowRight;
  return (
    <div
      data-testid="part-help"
      className="col-span-3 col-start-1 row-start-4 mt-3 grid gap-x-8 gap-y-3 border-t border-[var(--card-border)] pt-3 @min-[780px]:col-span-4 @min-[780px]:col-start-2 @min-[780px]:row-start-2 @min-[780px]:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"
    >
      <div className="min-w-0">
        <p className="text-xs text-foreground/70">{t("What it means", "شنو يعني")}</p>
        <p className="mt-0.5 text-pretty text-sm text-foreground">{help.means}</p>
        {said.map((line) => (
          <p key={line} className="mt-1 break-words text-xs text-foreground/80">
            {line}
          </p>
        ))}
      </div>
      {help.todo.length > 0 && (
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-6 gap-y-3 @min-[780px]:flex-nowrap">
          <div className="min-w-0">
            <p className="text-xs text-foreground/70">{t("What to do", "شنو تسوي")}</p>
            {help.todo.length === 1 ? (
              <p className="mt-0.5 text-pretty text-sm font-semibold text-foreground">
                <StepWords step={help.todo[0] ?? ""} />
              </p>
            ) : (
              <ol className="space-y-1">
                {help.todo.map((step, i) => (
                  <li key={step} className="flex gap-2 text-sm font-semibold text-foreground">
                    <span className="shrink-0 leading-6 tabular-nums text-foreground/70">{i + 1}.</span>
                    <p className="min-w-0 text-pretty leading-6">
                      <StepWords step={step} />
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
          {link && (
            <Link href={link.href} className={cn(QUIET_BUTTON, "shrink-0 whitespace-nowrap")} {...(link.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
              {link.label}
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
