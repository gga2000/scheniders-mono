"use client";

import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import { CopyableText } from "@/components/shared/copyable-text";
import { QUIET_BUTTON } from "@/components/shared/kit";
import { useT } from "@/lib/console-lang";
import type { HelpLink, HelpStep, PartHelp } from "@/lib/system-status-help";
import { cn } from "@/lib/utils";

/** A name to look for on another site, whole. */
const FAR_NAME = "whitespace-nowrap rounded-md bg-foreground/[0.06] px-1.5 py-0.5 font-mono text-xs font-medium";

/** A step's words; the names it ends on stand on their own line, each with a press to copy it. */
function StepWords({ step }: { step: HelpStep }) {
  return (
    <div className="min-w-0 text-sm font-semibold leading-6 text-foreground">
      <p className="text-pretty">
        {step.say.split("`").map((piece, i) =>
          i % 2 === 0 ? (
            piece
          ) : (
            <code key={i} dir="ltr" className={FAR_NAME}>
              {piece}
            </code>
          ),
        )}
      </p>
      {step.names && (
        <ul className="my-1 flex flex-wrap gap-1.5">
          {step.names.map((name) => (
            <li key={name} className="flex">
              <CopyableText value={name} className={cn(FAR_NAME, "max-sm:min-h-11 max-sm:px-3")} iconClassName="opacity-100" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Opens the place a step is done. */
function StepLink({ link, className }: { link: HelpLink; className?: string }) {
  const Icon = link.newTab ? ExternalLink : ArrowRight;
  return (
    <Link href={link.href} className={cn(QUIET_BUTTON, "shrink-0 whitespace-nowrap", className)} {...(link.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {link.label}
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
    </Link>
  );
}

/**
 * Under a red or amber part, in its own row: what it means for shops and the
 * team, and the next step. A lone step has its button at the end of the row;
 * in a list each button stands under the step it belongs to. On a wide card
 * it all starts under the part's name.
 */
export function PartHelpLine({ help, said = [] }: { help: PartHelp; /** What went wrong word for word: a line for each stopped job, or the order's own fault. */ said?: string[] }) {
  const t = useT();
  const lone = help.todo.length === 1 ? help.todo[0] : undefined;
  return (
    <div
      data-testid="part-help"
      className="col-span-3 col-start-1 row-start-4 mt-3 grid gap-x-8 gap-y-3 border-t border-[var(--card-border)] pt-3 @min-[780px]:col-span-4 @min-[780px]:col-start-2 @min-[780px]:row-start-2 @min-[780px]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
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
            {lone ? (
              <StepWords step={lone} />
            ) : (
              <ol className="space-y-1.5">
                {help.todo.map((step, i) => (
                  <li key={step.say} className="flex gap-2">
                    <span className="shrink-0 text-sm font-semibold leading-6 tabular-nums text-foreground/70">{i + 1}.</span>
                    <div className="min-w-0">
                      <StepWords step={step} />
                      {step.link && <StepLink link={step.link} className="my-1" />}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
          {lone?.link && <StepLink link={lone.link} />}
        </div>
      )}
    </div>
  );
}
