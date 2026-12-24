// =====================================================================
// Section — numbers_stat_strip
// =====================================================================
// Bold number strip — 3-4 big values paired with a label. Each item is
// `{ value, label_i18n }` so the digits / glyphs stay stable across
// locales (e.g. "10K+", "4.8★") while the descriptor is translated.
//
// `layout: "tiles"` is the one-product page's version: big rounded tiles
// two to a row, the first on the primary colour and the last on ink, and
// an odd last tile spanning the full width.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import {
  BentoCard,
  ScribbleHeading,
  Section,
} from "./helpers/primitives";
import { readsRtl } from "./helpers/reading";
import { cn } from "./helpers/utils";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";

const candyBg = z.enum(["mint", "butter", "lilac", "sky", "pink", "cream"]);

const schema = z.object({
  heading_i18n: i18nStringOptional,
  bg: candyBg,
  /** "row" (default, unchanged): one card with the numbers in a row.
   *  "tiles": one tile per number, up to five. */
  layout: z.enum(["row", "tiles"]).optional().catch(undefined),
  items: z.array(
    z.object({
      value: z.string(),
      label_i18n: i18nStringSchema,
    }),
  ),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { en: "By the numbers", ar: "بالأرقام" },
  bg: "butter",
  // Empty on purpose: sample reviews, press quotes or numbers would show
  // invented proof on a real store. Empty -> the section renders nothing.
  items: [],
};

function NumbersStatStripRender({
  props,
  ctx,
}: {
  props: Props;
  ctx: SectionRenderContext;
}) {
  const locale = ctx.runtime.locale;
  if (props.items.length === 0) return null;
  const heading = resolveI18n(props.heading_i18n, locale);
  if (props.layout === "tiles") {
    return <NumberTiles heading={heading} items={props.items} locale={locale} />;
  }
  const count = Math.min(props.items.length, 4);

  // Static (Tailwind-safe) responsive column classes keyed by stat count:
  // two-up on mobile, expanding to the full count on sm+.
  const STAT_COLS: Record<number, string> = {
    1: "grid-cols-1",
    2: "grid-cols-2",
    3: "grid-cols-2 sm:grid-cols-3",
    4: "grid-cols-2 sm:grid-cols-4",
  };

  return (
    <Section density="dense">
      <BentoCard
        bg={props.bg}
        size="md"
        className="p-bk-lg sm:p-bk-xl"
        style={{ borderRadius: "var(--bk-radius-card, 1.25rem)" }}
      >
        {heading && (
          <ScribbleHeading color="pink" className="mb-bk-lg">
            {heading}
          </ScribbleHeading>
        )}
        <div className={`grid gap-bk-md sm:gap-bk-lg ${STAT_COLS[count]}`}>
          {props.items.slice(0, 4).map((item, i) => {
            const label = resolveI18n(item.label_i18n, locale);
            return (
              <div key={`${i}-${item.value}`} className="text-center">
                <div
                  className="font-display font-black text-4xl sm:text-5xl tracking-tight"
                  style={{
                    color: "var(--bk-ink, #1a1a1a)",
                    fontFamily: "var(--bk-font-display, inherit)",
                  }}
                >
                  {item.value}
                </div>
                <p className="mt-bk-xs font-label font-bold text-xs uppercase tracking-[0.2em] text-bk-ink-soft">
                  {label}
                </p>
              </div>
            );
          })}
        </div>
      </BentoCard>
    </Section>
  );
}

const BENTO_MAX = 5;

/** Wider screens show the tiles in one row: three from a small tablet up,
 *  four and five only once there is room for a word like "USB-C" at the
 *  tile's size. Literal classes so Tailwind generates them. */
const ROW_COLS: Record<number, string> = {
  3: "sm:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
};
/** Undoes the phone's full-width odd last tile where the row takes over. */
const ROW_SPAN_RESET: Record<number, string> = {
  3: "sm:col-span-1 sm:min-h-32",
  5: "lg:col-span-1 lg:min-h-32",
};

function NumberTiles({
  heading,
  items,
  locale,
}: {
  heading: string;
  items: Props["items"];
  locale: SectionRenderContext["runtime"]["locale"];
}) {
  const tiles = items.slice(0, BENTO_MAX);
  const last = tiles.length - 1;
  const rtl = readsRtl(locale);
  return (
    <Section density="dense">
      {heading && (
        <h2
          className="mb-bk-md font-bk-display text-3xl font-black leading-tight"
          style={{ color: "var(--bk-ink, #1a1a1a)", fontFamily: "var(--bk-font-display, inherit)" }}
        >
          {heading}
        </h2>
      )}
      {/* The first, loudest tile sits where the reader starts: top right in
          Arabic and Kurdish (the document is LTR in every locale). */}
      <div className={cn("grid grid-cols-2 gap-bk-sm", ROW_COLS[tiles.length], rtl && "[direction:rtl]")}>
        {tiles.map((item, i) => {
          // First tile on the brand colour, last on ink, the rest on the
          // alternate surface: one loud tile, one dark, calm in between.
          const tone =
            i === 0 && last > 0
              ? { bg: "var(--bk-primary, #ffd83a)", fg: "var(--bk-on-primary, #1a1a1a)" }
              : i === last && last > 0
                ? { bg: "var(--bk-ink, #1a1a1a)", fg: "var(--bk-surface, #ffffff)" }
                : { bg: "var(--bk-surface-alt, #f5f0e6)", fg: "var(--bk-ink, #1a1a1a)" };
          return (
            <div
              key={`${i}-${item.value}`}
              className={cn(
                // The grid carries the reading direction, so "start" is the
                // reading edge here: right in Arabic, left in English.
                "flex min-h-32 flex-col items-start justify-between p-bk-md text-start",
                i === last && tiles.length % 2 === 1 && cn("col-span-2 min-h-24", ROW_SPAN_RESET[tiles.length]),
              )}
              style={{
                backgroundColor: tone.bg,
                color: tone.fg,
                borderRadius: "var(--bk-radius-card, 1.75rem)",
              }}
            >
              <bdi
                className="font-bk-display text-4xl font-black tabular-nums leading-none tracking-tight lg:text-5xl"
                style={{ fontFamily: "var(--bk-font-display, inherit)" }}
              >
                {item.value}
              </bdi>
              <p className="mt-bk-sm font-bk-body text-sm font-bold leading-snug opacity-80">
                {resolveI18n(item.label_i18n, locale)}
              </p>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "numbers_stat_strip",
  category: "content",
  name: { en: "Numbers strip", ar: "شريط الأرقام" },
  description: {
    en: "3-4 big numbers with localised labels.",
    ar: "3 أو 4 أرقام كبيرة، ويا وصف لكل رقم.",
  },
  thumbnail: "/sections/numbers_stat_strip.svg",
  // The product page carries its own facts as numbers (the one-product
  // template's tiles); empty items still render nothing there.
  valid_on: ["home", "about", "product"],
  schema,
  defaultProps,
  render: NumbersStatStripRender,
};

registerSection(definition);
export default definition;
