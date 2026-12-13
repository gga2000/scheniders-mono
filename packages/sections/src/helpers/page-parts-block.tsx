// =====================================================================
// PagePartsBlock — the shop owner's own product page parts
// =====================================================================
// Text, a list, a table or one fixed text for the whole kind of product
// (a warranty line), each under the name the owner gave it, in the shop's
// order. The storefront fills them (lib/queries withPageParts); a part
// with nothing in it never reaches here. Both product page looks use it.
// =====================================================================

import type { ReactNode } from "react";
import type { FilledPart, LocaleCode, PartPlace, PlacedPart } from "@scheniders/shared";
import { ChapterHeading } from "./chapter-heading";
import { MaterialIcon } from "./primitives";
import { readsRtl } from "./reading";
import { cn } from "./utils";

/** The parts that sit at one place on the page (above the description, under it, or at the end). */
export function partsAt(parts: readonly PlacedPart[] | undefined, at: PartPlace): PlacedPart[] {
  return (parts ?? []).filter((p) => p.at === at);
}

/**
 * A slot's content with the shop's parts above and under it, in the same
 * slot: a page with none renders exactly as before (React's useId counts
 * sibling slots, and a new one would renumber every id below it).
 */
export function withPartsAround(
  content: ReactNode,
  above: PlacedPart[],
  under: PlacedPart[],
  render: (parts: PlacedPart[]) => ReactNode,
): ReactNode {
  if (above.length === 0 && under.length === 0) return content;
  return (
    <>
      {above.length > 0 && render(above)}
      {content}
      {under.length > 0 && render(under)}
    </>
  );
}

const FONTS = {
  classic: { display: "font-display", body: "font-body" },
  express: { display: "font-bk-display", body: "font-bk-body" },
} as const;

export function PagePartsBlock({
  parts,
  locale,
  look,
  chapter = false,
}: {
  parts: readonly FilledPart[];
  locale: LocaleCode;
  look: keyof typeof FONTS;
  /** `heading_style: "chapter"` on the express page. */
  chapter?: boolean;
}) {
  const rtl = readsRtl(locale);
  const align = rtl ? "text-right" : "text-left";
  const font = FONTS[look];

  return parts.map((part) => (
    <section key={part.id} data-page-part={part.kind} className="border-t border-bk-divider pt-bk-md">
      {chapter ? (
        <ChapterHeading title={part.name} locale={locale} />
      ) : (
        <h2
          dir="auto"
          className={cn(
            "mb-2 text-lg font-black text-bk-ink",
            font.display,
            look === "classic" ? "text-center sm:text-xl" : align,
          )}
        >
          {part.name}
        </h2>
      )}

      {part.kind === "text" && (
        <p dir="auto" className={cn("whitespace-pre-line text-sm leading-relaxed text-bk-ink-soft", font.body, align)}>
          {part.text}
        </p>
      )}

      {part.kind === "fixed" && (
        <div
          className={cn(
            "flex items-start gap-3 rounded-bk-card border-bk border-bk-divider bg-bk-surface-alt p-3",
            rtl && "flex-row-reverse",
          )}
        >
          <MaterialIcon name="info" className="shrink-0 text-xl text-bk-ink" />
          <p
            dir="auto"
            className={cn("min-w-0 flex-1 whitespace-pre-line text-sm leading-relaxed text-bk-ink", font.body, align)}
          >
            {part.text}
          </p>
        </div>
      )}

      {part.kind === "list" && (
        <ul className="space-y-1.5">
          {part.items.map((item, i) => (
            <li key={`${item}-${i}`} className={cn("flex items-start gap-2.5", rtl && "flex-row-reverse")}>
              <span aria-hidden="true" className="mt-[0.55rem] size-1.5 shrink-0 rounded-full bg-bk-ink" />
              <span dir="auto" className={cn("min-w-0 flex-1 text-sm leading-relaxed text-bk-ink", font.body, align)}>
                {item}
              </span>
            </li>
          ))}
        </ul>
      )}

      {part.kind === "table" && <PartTable rows={part.rows} rtl={rtl} font={font.body} />}
    </section>
  ));
}

/** Headings row first. Arabic reads its first column on the right: the
 *  document stays LTR, so the cells are laid out reversed, never `dir`. */
function PartTable({ rows, rtl, font }: { rows: string[][]; rtl: boolean; font: string }) {
  const width = Math.max(...rows.map((row) => row.length));
  const cells = (row: string[]) => {
    const full = Array.from({ length: width }, (_, i) => row[i] ?? "");
    return rtl ? full.reverse() : full;
  };
  const [head, ...body] = rows;
  const align = rtl ? "text-right" : "text-left";

  return (
    <div className="overflow-x-auto rounded-bk-card border-bk border-bk-divider">
      <table className={cn("w-full border-collapse text-sm", font)}>
        <thead className="bg-bk-surface-alt">
          <tr>
            {cells(head ?? []).map((cell, i) => (
              <th key={i} scope="col" dir="auto" className={cn("px-3 py-2 font-bold text-bk-ink", align)}>
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, r) => (
            <tr key={r} className="border-t border-bk-divider">
              {cells(row).map((cell, i) => (
                <td key={i} dir="auto" className={cn("px-3 py-2 tabular-nums text-bk-ink-soft", align)}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
