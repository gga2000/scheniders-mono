"use client";

// =====================================================================
// Client half of `accordion_richtext` — the opt-in `layout: "quiet"` list.
// =====================================================================
// One hairline-ruled list with a single ink chevron per row and panels
// that animate their height (grid rows 0fr → 1fr — native <details>
// cannot). The server file resolves every i18n string, so this island
// receives plain strings and booleans only and imports nothing from it.
// The cards default stays server-only <details> with zero JS. An optional
// call row (resolved server-side) closes the list.
// =====================================================================

import { useId, useState } from "react";
import { cn } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon, Section } from "./helpers/primitives";
import { ActionPill, ActionRow } from "./helpers/action-row";
import { ChapterHeading } from "./helpers/chapter-heading";

export interface QuietItem {
  /** The panel's stored index: it names the fields inline editing writes
   *  back, so a panel not shown leaves the others' fields as they are. */
  index: number;
  title: string;
  body: string;
  /** False for a body the store writes from its settings: not the
   *  merchant's text, so not editable in place. */
  bodyOwn: boolean;
}

/** The call row, resolved by the server file (`resolveCallRow`). */
export interface QuietCallRow {
  prompt: string;
  action: string;
  /** Display form, `0777 970 3832`. */
  number: string;
  /** `tel:+964…`. */
  href: string;
}

/** Next open-set after tapping row `i`. Tapping an open row closes it;
 *  otherwise exclusive mode replaces the set, multi mode appends. Pure —
 *  never mutates `open`. */
export function toggleOpen(
  open: readonly number[],
  i: number,
  exclusive: boolean,
): readonly number[] {
  if (open.includes(i)) return open.filter((n) => n !== i);
  return exclusive ? [i] : [...open, i];
}

/** Paragraphs are separated by a blank line; single newlines stay inside
 *  the paragraph (rendered by `whitespace-pre-line`). */
export function splitParagraphs(text: string): string[] {
  return text.split(/\n{2,}/);
}

export function AccordionRichtextQuiet({
  heading,
  items,
  exclusive,
  rtl,
  call,
  chapterLocale,
  column,
}: {
  heading: string;
  items: readonly QuietItem[];
  exclusive: boolean;
  rtl: boolean;
  /** The centred column's class on a wide screen (helpers/buy-column);
   *  absent = the page's full width. */
  column?: string;
  /** Null = no row (the default). */
  call: QuietCallRow | null;
  /** Set (`heading_style: "chapter"`) = the heading is a ChapterHeading in
   *  this locale. Absent = today's h2. */
  chapterLocale?: LocaleCode;
}) {
  const [open, setOpen] = useState<readonly number[]>([]);
  const baseId = useId();
  const textSide = rtl ? "text-right" : "text-left";

  return (
    <Section density="dense" className={column}>
      {heading &&
        (chapterLocale ? (
          <ChapterHeading title={heading} locale={chapterLocale} titleField="heading_i18n" />
        ) : (
          <h2
            data-i18n-field="heading_i18n"
            className={cn(
              "mb-bk-sm font-bk-display text-lg font-black text-bk-ink",
              textSide,
            )}
          >
            {heading}
          </h2>
        ))}
      <div className="divide-y divide-bk-divider border-y border-bk-divider">
        {items.map((item, i) => {
          const isOpen = open.includes(i);
          const panelId = `${baseId}-p${i}`;
          return (
            <div key={`${i}-${item.title}`}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpen((o) => toggleOpen(o, i, exclusive))}
                className={cn(
                  "flex min-h-14 w-full items-center gap-3 py-4 text-bk-ink transition-opacity duration-bk-fast active:opacity-70 motion-reduce:transition-none",
                  rtl && "flex-row-reverse",
                )}
              >
                <span
                  data-i18n-field={`items[${item.index}].title_i18n`}
                  className={cn(
                    "flex-1 font-bk-display text-base font-bold leading-snug text-balance",
                    textSide,
                  )}
                >
                  {item.title}
                </span>
                <MaterialIcon
                  name="expand_more"
                  className={cn(
                    "shrink-0 text-xl text-bk-ink transition-transform duration-bk-base ease-out motion-reduce:transition-none",
                    isOpen && "rotate-180",
                  )}
                />
              </button>
              <div
                id={panelId}
                className="grid transition-[grid-template-rows] duration-bk-base ease-out motion-reduce:transition-none"
                style={{ gridTemplateRows: isOpen ? "1fr" : "0fr" }}
              >
                <div className="min-h-0 overflow-hidden" inert={!isOpen}>
                  <div
                    data-i18n-field={item.bodyOwn ? `items[${item.index}].body_i18n` : undefined}
                    className={cn(
                      "space-y-3 pb-5 transition-opacity duration-bk-base motion-reduce:transition-none",
                      rtl ? "pl-8" : "pr-8",
                      isOpen ? "opacity-100" : "opacity-0",
                    )}
                  >
                    {splitParagraphs(item.body).map((p, j) => (
                      <p
                        key={j}
                        dir="auto"
                        className={cn(
                          "whitespace-pre-line font-bk-body text-[15px] leading-loose text-bk-ink-soft text-pretty",
                          textSide,
                        )}
                      >
                        {p}
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {call && (
        <ActionRow
          kind="call"
          rtl={rtl}
          action={
            <ActionPill
              href={call.href}
              external={false}
              rtl={rtl}
              icon={<MaterialIcon name="call" className="shrink-0 text-lg" />}
              label={call.action}
              labelField="call_row.action_i18n"
            />
          }
        >
          <p
            data-i18n-field="call_row.prompt_i18n"
            className="font-bk-body text-sm font-bold leading-snug text-bk-ink text-balance"
          >
            {call.prompt}
          </p>
          <p className="font-bk-body text-xs tabular-nums text-bk-ink-soft">
            <bdi>{call.number}</bdi>
          </p>
        </ActionRow>
      )}
    </Section>
  );
}
