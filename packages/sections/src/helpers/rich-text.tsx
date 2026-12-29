// =====================================================================
// RichText — a description as its merchant shaped it
// =====================================================================
// The headings, lists, bold words and links written in the merchant app's
// description editor, drawn in the page's own type (shared/rich-text reads
// them; the storefront hands them over as `description_rich`, on the
// product's own page). A plain description has none, and its section draws
// the paragraph it always did.
// =====================================================================

import { createElement, Fragment, type ReactNode } from "react";
import type { LocaleCode, RichAlign, RichBlock, RichRun } from "@scheniders/shared";
import { readsRtl } from "./reading";
import { StoreLink } from "./store-context";
import { cn } from "./utils";

const LINK = "font-bold underline decoration-1 underline-offset-4";
const ALIGN: Record<RichAlign, string> = { left: "text-left", center: "text-center", right: "text-right" };

function Run({ run }: { run: RichRun }) {
  const words = (run.marks ?? []).reduce<ReactNode>((inside, mark) => createElement(mark, null, inside), run.text);
  if (!run.href) return words;
  if (run.href.startsWith("/")) {
    return (
      <StoreLink href={run.href} className={LINK}>
        {words}
      </StoreLink>
    );
  }
  // The web opens beside the store, not over it; a call or a mail opens its app.
  const web = run.href.startsWith("http");
  return (
    <a href={run.href} className={LINK} {...(web ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {words}
    </a>
  );
}

const words = (runs: readonly RichRun[]) =>
  runs.map((run, i) => (
    <Fragment key={i}>
      <Run run={run} />
    </Fragment>
  ));

export function RichText({
  blocks,
  locale,
  headingClassName,
}: {
  blocks: readonly RichBlock[];
  locale: LocaleCode;
  /** The page's title font. */
  headingClassName: string;
}) {
  return (
    <div className={cn("space-y-[0.85em] whitespace-pre-line", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left [direction:ltr]")}>
      {blocks.map((block, i) => {
        if (block.kind === "list") {
          const List = block.ordered ? "ol" : "ul";
          return (
            <List key={i} className={cn("space-y-[0.35em] ps-[1.4em]", block.ordered ? "list-decimal" : "list-disc")}>
              {block.items.map((item, n) => (
                <li key={n}>{words(item)}</li>
              ))}
            </List>
          );
        }
        const side = block.align && ALIGN[block.align];
        return block.kind === "heading" ? (
          <h3 key={i} className={cn("pt-[0.4em] text-[1.15em] font-bold leading-snug text-bk-ink first:pt-0", headingClassName, side)}>
            {words(block.runs)}
          </h3>
        ) : (
          <p key={i} className={side}>
            {words(block.runs)}
          </p>
        );
      })}
    </div>
  );
}
